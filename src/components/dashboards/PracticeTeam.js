import React, { useEffect, useState } from 'react';
import { Button, StyleSheet, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../../api/axiosInstance';

const emptyMember = { name: '', email: '', password: '', role: 'accountant' };

const labels = { accountant: 'Accountant', admin: 'Office Admin' };

function AccessPicker({ value, onChange, busy, availableRoles }) {
  return <Picker accessibilityLabel="Staff access" selectedValue={value} onValueChange={onChange} enabled={!busy}>
    {!availableRoles.includes(value) && <Picker.Item label={`${labels[value]} (outside package)`} value={value} enabled={false} />}
    {availableRoles.map((role) => <Picker.Item key={role} label={labels[role]} value={role} />)}
  </Picker>;
}

function errorMessage(error) {
  return error.response?.data?.errors?.join(', ') || error.response?.data?.error || error.message;
}

export default function PracticeTeam({ modules }) {
  const [fields, setFields] = useState(emptyMember);
  const [members, setMembers] = useState([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const availableRoles = [
    ...(modules.includes('accounting') ? ['accountant'] : []),
    ...(modules.includes('virtual_office') ? ['admin'] : []),
  ];
  const selectedRole = availableRoles.includes(fields.role) ? fields.role : availableRoles[0];

  useEffect(() => {
    api.get('/api/practice/team').then(({ data }) => setMembers(data))
      .catch((failure) => setError(errorMessage(failure))).finally(() => setBusy(false));
  }, []);

  async function save(request, onSuccess) {
    setBusy(true);
    setError('');
    try {
      const { data } = await request();
      setMembers((current) => current.some((member) => member.id === data.id)
        ? current.map((member) => member.id === data.id ? data : member)
        : [...current, data]);
      onSuccess?.();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  function update(member, changes) {
    save(() => api.patch(`/api/practice/team/${member.id}`, { member: changes }));
  }

  return <View style={styles.container}>
    <Text style={styles.title}>Practice Team</Text>
    {modules.includes('accounting') && <Text>Accountants work in Virtual Accountant.</Text>}
    {modules.includes('virtual_office') && <Text>Office Admins work in Virtual Office.</Text>}
    {!availableRoles.length && <Text>Staff accounts are available for Virtual Accountant and Virtual Office packages.</Text>}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {!!availableRoles.length && <>
    <TextInput accessibilityLabel="Name" placeholder="Name" value={fields.name} onChangeText={(name) => setFields({ ...fields, name })} style={styles.input} />
    <TextInput accessibilityLabel="Email" placeholder="Email" keyboardType="email-address" autoCapitalize="none" value={fields.email} onChangeText={(email) => setFields({ ...fields, email })} style={styles.input} />
    <TextInput accessibilityLabel="Initial password" placeholder="Initial password (at least 12 characters)" autoComplete="new-password" secureTextEntry value={fields.password} onChangeText={(password) => setFields({ ...fields, password })} style={styles.input} />
    <AccessPicker value={selectedRole} onChange={(role) => setFields({ ...fields, role })} busy={busy} availableRoles={availableRoles} />
    <Button title="Create staff account" disabled={busy || !fields.name.trim() || !fields.email.trim() || fields.password.length < 12}
      onPress={() => save(() => api.post('/api/practice/team', { member: { ...fields, role: selectedRole } }), () => setFields(emptyMember))} />
    </>}
    {members.map((member) => <View key={member.id} style={styles.member}>
      <Text style={styles.title}>{member.name}</Text>
      <Text>{member.email} · {member.status}</Text>
      <AccessPicker value={member.role} busy={busy || !availableRoles.length} availableRoles={availableRoles} onChange={(role) => availableRoles.includes(role) && role !== member.role && update(member, { role })} />
      <Button title={member.status === 'active' ? 'Suspend' : 'Reactivate'} disabled={busy || (member.status !== 'active' && !availableRoles.includes(member.role))}
        onPress={() => update(member, { status: member.status === 'active' ? 'suspended' : 'active' })} />
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  container: { gap: 10, paddingBottom: 16 },
  title: { fontSize: 18, fontWeight: '700', color: '#111827' },
  input: { backgroundColor: 'white', borderColor: '#d1d5db', borderWidth: 1, borderRadius: 8, padding: 12 },
  member: { backgroundColor: 'white', borderColor: '#d1d5db', borderWidth: 1, borderRadius: 8, padding: 12, gap: 4 },
  error: { color: '#b91c1c' },
});
