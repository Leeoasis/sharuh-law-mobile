import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { logout } from '../../redux/actions/logout';
import AccountingHub from '../accounting/AccountingHub';
import VirtualOfficeHub from '../office/VirtualOfficeHub';
import DashboardScreen from './DashboardScreen';

export default function PracticeDashboard({ navigation }) {
  const user = useSelector((state) => state.auth.user);
  const dispatch = useDispatch();
  const practice = user?.practice_workspace;
  if (user?.role === 'admin' && practice) return <DashboardScreen role="lawyer" navigation={navigation} practice={practice} />;
  if (user?.role !== 'practice_staff' || !['accountant', 'admin'].includes(practice?.role)) return null;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>{practice.name}</Text>
          <Text style={styles.eyebrow}>{practice.role === 'accountant' ? 'Virtual Accountant' : 'Virtual Office'}</Text>
        </View>
        <TouchableOpacity style={styles.switchButton} onPress={() => dispatch(logout())}>
          <Text style={styles.switchText}>Log out</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.content}>
        {practice.role === 'accountant' ? <AccountingHub /> : <ScrollView keyboardShouldPersistTaps="handled"><VirtualOfficeHub /></ScrollView>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f4f6' },
  header: { backgroundColor: '#111827', paddingTop: 44, paddingHorizontal: 16, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerCopy: { flex: 1 },
  eyebrow: { color: '#f59e0b', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
  title: { color: 'white', fontSize: 19, fontWeight: '800', marginTop: 3 },
  switchButton: { backgroundColor: 'white', borderRadius: 8, paddingVertical: 9, paddingHorizontal: 11 },
  switchText: { color: '#111827', fontSize: 12, fontWeight: '800' },
  content: { flex: 1 },
});
