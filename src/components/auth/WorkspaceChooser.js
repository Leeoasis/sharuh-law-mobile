import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSelector } from 'react-redux';

export default function WorkspaceChooser({ navigation }) {
  const user = useSelector((state) => state.auth.user);
  const practice = user?.practice_workspace;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>Welcome back</Text>
        <Text style={styles.title}>Choose a workspace</Text>
        <Text style={styles.description}>Select where you want to continue. You can switch workspaces later.</Text>
        <TouchableOpacity style={styles.card} onPress={() => navigation.replace('AdminDashboard')}>
          <Text style={styles.cardTitle}>Admin workspace</Text>
          <Text style={styles.cardDescription}>Manage Legal Suise platform operations.</Text>
        </TouchableOpacity>
        {practice ? (
          <TouchableOpacity style={styles.card} onPress={() => navigation.replace('PracticeDashboard')}>
            <Text style={styles.cardTitle}>{practice.name}</Text>
            <Text style={styles.cardDescription}>Open the practitioner dashboard and manage your team.</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f4f6' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  eyebrow: { color: '#0f766e', fontSize: 12, fontWeight: '800', letterSpacing: 1.5, textTransform: 'uppercase' },
  title: { color: '#111827', fontSize: 28, fontWeight: '900', marginTop: 6 },
  description: { color: '#4b5563', fontSize: 15, lineHeight: 22, marginTop: 10, marginBottom: 22 },
  card: { backgroundColor: 'white', borderColor: '#d1d5db', borderWidth: 1, borderRadius: 14, padding: 20, marginBottom: 12 },
  cardTitle: { color: '#111827', fontSize: 18, fontWeight: '800' },
  cardDescription: { color: '#4b5563', fontSize: 14, lineHeight: 20, marginTop: 7 },
});
