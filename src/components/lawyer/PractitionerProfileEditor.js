import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { useSelector } from 'react-redux';
import * as DocumentPicker from 'expo-document-picker';
import Toast from 'react-native-toast-message';
import api from '../../api/axiosInstance';

const TEXT_FIELDS = [
  ['name', 'Name'],
  ['designation', 'Designation'],
  ['firm', 'Firm'],
  ['location', 'Location'],
  ['qualifications', 'Qualifications'],
  ['admission_information', 'Admission information'],
  ['areas_of_expertise', 'Practice areas (comma separated)'],
  ['sub_practice_areas', 'Sub-practice areas (comma separated)'],
  ['geographic_coverage', 'Geographic coverage (comma separated)'],
  ['preferred_court', 'Courts / jurisdictions (comma separated)'],
  ['languages', 'Languages (comma separated)'],
];
const NUMBER_FIELDS = [
  ['experience_years', 'Experience (years)'],
  ['rate', 'Hourly rate (ZAR)'],
  ['consultation_fee_cents', 'Consultation fee (cents)'],
  ['consultation_duration_minutes', 'Consultation duration (minutes)'],
  ['starting_price_cents', 'Starting price (cents)'],
];
const BOOLEAN_FIELDS = [
  ['quote_required', 'Quotation required'],
  ['accepting_new_matters', 'Accepting new matters'],
  ['consultation_available', 'Consultations available'],
  ['remote_consultations', 'Remote consultations'],
  ['urgent_matters', 'Urgent matters'],
];
const errorMessage = (error) =>
  error.response?.data?.errors?.join(', ') ||
  error.response?.data?.error ||
  error.response?.data?.message ||
  error.message ||
  'Unable to save practice profile.';

function Field({ label, value, onChangeText, keyboardType }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} value={String(value ?? '')} onChangeText={onChangeText} keyboardType={keyboardType} style={styles.input} />
    </View>
  );
}

export default function PractitionerProfileEditor({ user }) {
  const token = useSelector((state) => state.auth.token);
  const [profile, setProfile] = useState(null);
  const [catalogue, setCatalogue] = useState([]);
  const [offerings, setOfferings] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get(`/api/practitioners/${user.id}`),
      api.get('/services'),
    ]).then(([profileResponse, serviceResponse]) => {
      if (!active) return;
      setProfile(profileResponse.data);
      setCatalogue(serviceResponse.data);
      setOfferings(Object.fromEntries(profileResponse.data.services.map((service) => [service.id, service.fixed_fee_cents ?? ''])));
    }).catch((failure) => {
      if (active) setError(errorMessage(failure));
    });
    return () => { active = false; };
  }, [user.id]);

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const practitioner = Object.fromEntries([...TEXT_FIELDS, ...BOOLEAN_FIELDS].map(([key]) => [key, profile[key]]));
      NUMBER_FIELDS.forEach(([key]) => {
        practitioner[key] = profile[key] === '' || profile[key] == null ? null : Number(profile[key]);
      });
      await api.patch(`/api/practitioners/${user.id}`, { practitioner });
      const response = await api.put(`/api/practitioners/${user.id}/services`, {
        services: Object.entries(offerings).map(([serviceId, amount]) => ({
          service_id: Number(serviceId),
          fixed_fee_cents: amount === '' ? null : Number(amount),
        })),
      });
      setProfile(response.data);
      Toast.show({ type: 'success', text1: 'Practice profile saved' });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const uploadPhoto = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/png', 'image/jpeg'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      if (file.size && file.size > 10 * 1024 * 1024) throw new Error('Choose an image no larger than 10 MB.');
      setBusy(true);
      setError('');
      const body = new FormData();
      body.append('file', {
        uri: file.uri,
        name: file.name || 'practitioner-photo.jpg',
        type: file.mimeType || 'image/jpeg',
      });
      const response = await api.post(`/api/practitioners/${user.id}/photograph`, body);
      setProfile(response.data);
      Toast.show({ type: 'success', text1: 'Photograph uploaded' });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  if (!profile) return <View style={styles.center}>{error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color="#f59e0b" />}</View>;

  return (
    <View style={styles.screen}>
      <Text style={styles.heading}>Practice profile</Text>
      <Text style={styles.helper}>Complete your professional details so clients can assess your expertise and services.</Text>
      <Text style={styles.meta}>Marketplace verification: {profile.verification_state || 'pending'}</Text>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {TEXT_FIELDS.map(([key, label]) => (
        <Field key={key} label={label} value={profile[key]} onChangeText={(value) => setProfile((current) => ({ ...current, [key]: value }))} />
      ))}
      {NUMBER_FIELDS.map(([key, label]) => (
        <Field key={key} label={label} value={profile[key]} keyboardType="numeric" onChangeText={(value) => setProfile((current) => ({ ...current, [key]: value }))} />
      ))}
      {BOOLEAN_FIELDS.map(([key, label]) => (
        <TouchableOpacity key={key} accessibilityRole="checkbox" accessibilityState={{ checked: Boolean(profile[key]) }} onPress={() => setProfile((current) => ({ ...current, [key]: !current[key] }))} style={styles.toggleRow}>
          <View style={[styles.checkbox, profile[key] && styles.checked]} />
          <Text style={styles.body}>{label}</Text>
        </TouchableOpacity>
      ))}
      <Text style={styles.sectionTitle}>Services and fixed fees</Text>
      {!catalogue.length && <Text style={styles.helper}>Administrators have not configured services yet.</Text>}
      {catalogue.map((service) => {
        const selected = Object.prototype.hasOwnProperty.call(offerings, service.id);
        return (
          <View key={service.id} style={styles.serviceCard}>
            <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={() => setOfferings((current) => {
              const next = { ...current };
              if (Object.prototype.hasOwnProperty.call(next, service.id)) delete next[service.id];
              else next[service.id] = '';
              return next;
            })} style={styles.toggleRow}>
              <View style={[styles.checkbox, selected && styles.checked]} />
              <Text style={styles.body}>{service.name}</Text>
            </TouchableOpacity>
            {selected && <Field label={`${service.name} fixed fee (cents, optional)`} value={offerings[service.id]} keyboardType="numeric" onChangeText={(value) => setOfferings((current) => ({ ...current, [service.id]: value }))} />}
          </View>
        );
      })}
      <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={save} style={[styles.button, busy && styles.disabled]}>
        <Text style={styles.buttonText}>{busy ? 'Saving…' : 'Save practice profile'}</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={uploadPhoto} style={[styles.button, styles.secondaryButton, busy && styles.disabled]}>
        <Text style={[styles.buttonText, styles.secondaryText]}>Upload professional photograph</Text>
      </TouchableOpacity>
      {profile.photograph_path && token && <Image
        source={{ uri: `${api.defaults.baseURL}${profile.photograph_path}`, headers: { Authorization: `Bearer ${token}` } }}
        style={styles.photo}
        accessibilityLabel="Professional photograph"
      />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { paddingVertical: 30, alignItems: 'center' },
  heading: { color: '#111827', fontSize: 24, fontWeight: '900' },
  sectionTitle: { color: '#111827', fontSize: 18, fontWeight: '800', marginTop: 16 },
  helper: { color: '#6b7280', fontSize: 14, lineHeight: 20, marginVertical: 8 },
  error: { color: '#b91c1c', backgroundColor: '#fee2e2', borderRadius: 8, padding: 10, marginVertical: 8 },
  field: { marginVertical: 6 },
  label: { color: '#374151', fontSize: 13, fontWeight: '700', marginBottom: 5 },
  input: { color: '#111827', backgroundColor: 'white', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10 },
  meta: { color: '#6b7280', marginTop: 8 },
  body: { color: '#374151', fontSize: 15 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  checkbox: { width: 21, height: 21, borderRadius: 5, borderWidth: 2, borderColor: '#9ca3af' },
  checked: { borderColor: '#059669', backgroundColor: '#059669' },
  serviceCard: { backgroundColor: 'white', borderColor: '#e5e7eb', borderWidth: 1, borderRadius: 10, padding: 10, marginVertical: 4 },
  button: { backgroundColor: '#f59e0b', borderRadius: 9, paddingVertical: 12, alignItems: 'center', marginVertical: 6 },
  secondaryButton: { backgroundColor: '#e5e7eb' },
  disabled: { opacity: 0.5 },
  buttonText: { color: 'white', fontWeight: '800' },
  secondaryText: { color: '#1f2937' },
  photo: { width: 100, height: 100, borderRadius: 50, alignSelf: 'center', marginVertical: 12 },
});
