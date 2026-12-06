import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import Toast from 'react-native-toast-message';
import api from '../../api/axiosInstance';

const errorMessage = (error) =>
  error.response?.data?.errors?.join(', ') ||
  error.response?.data?.error ||
  error.response?.data?.message ||
  error.message ||
  'Unable to complete this action.';

function Field({ label, value, onChangeText, keyboardType }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} keyboardType={keyboardType} style={styles.input} />
    </View>
  );
}

function Button({ title, onPress, disabled, secondary }) {
  return (
    <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondary, disabled && styles.disabled]}>
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{title}</Text>
    </TouchableOpacity>
  );
}

export default function MarketplaceSettings() {
  const [services, setServices] = useState([]);
  const [lawyers, setLawyers] = useState([]);
  const [selectedService, setSelectedService] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [parentId, setParentId] = useState('');
  const [verification, setVerification] = useState({});
  const [expiry, setExpiry] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [serviceResponse, lawyerResponse] = await Promise.all([
      api.get('/services'),
      api.get('/api/lawyers'),
    ]);
    setServices(serviceResponse.data);
    setLawyers(lawyerResponse.data);
    setVerification(Object.fromEntries(lawyerResponse.data.map((lawyer) => [
      lawyer.id,
      lawyer.verification_state || (lawyer.approved ? 'verified' : 'pending'),
    ])));
  }, []);

  useEffect(() => {
    let active = true;
    load().catch((failure) => {
      if (active) setError(errorMessage(failure));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [load]);

  const act = async (operation, success) => {
    setBusy(true);
    setError('');
    try {
      await operation();
      await load();
      if (success) Toast.show({ type: 'success', text1: success });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const createService = () => {
    if (!serviceName.trim()) {
      setError('Enter a service or practice-area name.');
      return;
    }
    act(async () => {
      await api.post('/services', { service: { name: serviceName.trim(), parent_id: parentId || null } });
      setServiceName('');
      setParentId('');
    }, 'Service created');
  };

  const renameService = () => {
    if (!selectedService || !serviceName.trim()) {
      setError('Select a service and enter its updated name.');
      return;
    }
    act(async () => {
      await api.patch(`/services/${selectedService}`, { service: { name: serviceName.trim() } });
      setServiceName('');
    }, 'Service updated');
  };

  const saveVerification = (lawyer) => act(async () => {
    const state = verification[lawyer.id] || 'pending';
    const expiryValue = expiry[lawyer.id];
    await api.patch(`/api/practitioners/${lawyer.id}/verification`, {
      verification: {
        verification_state: state,
        verification_expires_at: expiryValue ? new Date(expiryValue).toISOString() : null,
      },
    });
  }, 'Practitioner verification updated');

  return (
    <View style={styles.screen}>
      <Text style={styles.heading}>Marketplace settings</Text>
      <Text style={styles.helper}>Manage marketplace practice areas, services, and practitioner verification.</Text>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {loading ? <ActivityIndicator color="#f59e0b" /> : <>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Practice areas and services</Text>
          <Field label="Name" value={serviceName} onChangeText={setServiceName} />
          <Text style={styles.label}>Parent practice area</Text>
          <View style={styles.picker}>
            <Picker selectedValue={parentId} onValueChange={setParentId}>
              <Picker.Item label="Root practice area" value="" />
              {services.filter((service) => !service.parent_id).map((service) => <Picker.Item key={service.id} label={service.name} value={String(service.id)} />)}
            </Picker>
          </View>
          <Button title="Create service" onPress={createService} disabled={busy} />
          {!!services.length && <>
            <Text style={[styles.label, styles.spaced]}>Service to rename</Text>
            <View style={styles.picker}>
              <Picker selectedValue={selectedService} onValueChange={(value) => {
                setSelectedService(value);
                const service = services.find((item) => String(item.id) === String(value));
                if (service) setServiceName(service.name);
              }}>
                <Picker.Item label="Choose a service" value="" />
                {services.map((service) => <Picker.Item key={service.id} label={service.name} value={String(service.id)} />)}
              </Picker>
            </View>
            <Button title="Save name" secondary onPress={renameService} disabled={busy || !selectedService} />
          </>}
        </View>
        {services.map((service) => (
          <View key={service.id} style={styles.serviceRow}>
            <View style={styles.serviceCopy}>
              <Text style={styles.cardTitle}>{service.name}</Text>
              <Text style={styles.meta}>{service.active ? 'Active' : 'Inactive'}{service.parent_id ? ` · Parent #${service.parent_id}` : ' · Root practice area'}</Text>
            </View>
            <Button title={service.active ? 'Deactivate' : 'Activate'} secondary disabled={busy} onPress={() => act(
              () => api.patch(`/services/${service.id}`, { service: { active: !service.active } }),
              service.active ? 'Service deactivated' : 'Service activated',
            )} />
          </View>
        ))}
        <Text style={[styles.heading, styles.sectionHeading]}>Practitioner verification</Text>
        <Text style={styles.helper}>Marketplace verification is separate from platform approval, registration payment, and debit-mandate checks.</Text>
        {!lawyers.length && <Text style={styles.empty}>No practitioners are available.</Text>}
        {lawyers.map((lawyer) => (
          <View key={lawyer.id} style={styles.card}>
            <Text style={styles.cardTitle}>{lawyer.name}</Text>
            <Text style={styles.meta}>{lawyer.email}</Text>
            <Text style={styles.meta}>Platform approval: {lawyer.approved ? 'Approved' : 'Pending'}</Text>
            <Text style={styles.label}>Marketplace verification</Text>
            <View style={styles.picker}>
              <Picker selectedValue={verification[lawyer.id] || 'pending'} onValueChange={(value) => setVerification((current) => ({ ...current, [lawyer.id]: value }))}>
                {['pending', 'verified', 'expired', 'suspended'].map((value) => <Picker.Item key={value} label={value} value={value} />)}
              </Picker>
            </View>
            <Field label="Verification expiry (ISO date/time)" value={expiry[lawyer.id] || ''} onChangeText={(value) => setExpiry((current) => ({ ...current, [lawyer.id]: value }))} />
            <Button title="Save verification" disabled={busy} onPress={() => saveVerification(lawyer)} />
          </View>
        ))}
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  heading: { color: '#111827', fontSize: 24, fontWeight: '900', marginBottom: 8 },
  sectionHeading: { marginTop: 16 },
  helper: { color: '#6b7280', fontSize: 14, lineHeight: 20, marginVertical: 8 },
  error: { color: '#b91c1c', backgroundColor: '#fee2e2', borderRadius: 8, padding: 10, marginVertical: 8 },
  field: { marginVertical: 6 },
  label: { color: '#374151', fontSize: 13, fontWeight: '700', marginBottom: 5 },
  input: { color: '#111827', backgroundColor: 'white', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10 },
  picker: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 9, overflow: 'hidden', backgroundColor: 'white', marginBottom: 8 },
  card: { backgroundColor: 'white', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, padding: 14, marginVertical: 7 },
  cardTitle: { color: '#111827', fontSize: 16, fontWeight: '800' },
  meta: { color: '#6b7280', marginTop: 5, fontSize: 13 },
  spaced: { marginTop: 14 },
  button: { backgroundColor: '#f59e0b', borderRadius: 9, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center', marginVertical: 5 },
  secondary: { backgroundColor: '#e5e7eb' },
  disabled: { opacity: 0.5 },
  buttonText: { color: 'white', fontWeight: '800', fontSize: 12 },
  secondaryText: { color: '#1f2937' },
  serviceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: 1, borderColor: '#e5e7eb', paddingVertical: 8 },
  serviceCopy: { flex: 1 },
  empty: { color: '#6b7280', textAlign: 'center', paddingVertical: 20 },
});
