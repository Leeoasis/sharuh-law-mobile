import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Toast from 'react-native-toast-message';
import api from '../../api/axiosInstance';
import AppTopBar from '../common/AppTopBar';
import PasswordInput from './PasswordInput';

const PasswordReset = ({ navigation, route }) => {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(route.params?.reset_password_token || '');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [requestSent, setRequestSent] = useState(false);

  useEffect(() => {
    if (route.params?.reset_password_token) setToken(route.params.reset_password_token);
  }, [route.params?.reset_password_token]);

  const requestInstructions = async () => {
    if (loading) return;
    if (!email.trim()) {
      Toast.show({ type: 'error', text1: 'Enter your email address' });
      return;
    }
    setLoading(true);
    try {
      const response = await api.post('/password', { user: { email: email.trim() } });
      setRequestSent(true);
      Toast.show({ type: 'success', text1: response.data?.message || 'Check your email for reset instructions.' });
    } catch (error) {
      Toast.show({ type: 'error', text1: error.response?.data?.error || 'Unable to send password reset instructions.' });
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    if (loading) return;
    if (!token.trim()) {
      Toast.show({ type: 'error', text1: 'Open the reset link from your email or paste its reset token.' });
      return;
    }
    if (password.length < 6) {
      Toast.show({ type: 'error', text1: 'Password must be at least 6 characters.' });
      return;
    }
    if (password !== confirmation) {
      Toast.show({ type: 'error', text1: 'Passwords do not match.' });
      return;
    }
    setLoading(true);
    try {
      const response = await api.put('/password', {
        user: {
          reset_password_token: token.trim(),
          password,
          password_confirmation: confirmation,
        },
      });
      Toast.show({ type: 'success', text1: response.data?.message || 'Password updated. Sign in with your new password.' });
      navigation.navigate('Login');
    } catch (error) {
      const message = error.response?.data?.error || error.response?.data?.message || 'Unable to reset password. The token may have expired.';
      Toast.show({ type: 'error', text1: String(message) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <AppTopBar showBack />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.eyebrow}>Account access</Text>
          <Text style={styles.title}>Reset your password</Text>
          <Text style={styles.description}>Enter your account email and we’ll send a secure reset link. Reset links expire after six hours.</Text>
          <Text style={styles.label}>Email</Text>
          <TextInput
            accessibilityLabel="Email"
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading}
          />
          <TouchableOpacity style={[styles.button, loading && styles.disabled]} onPress={requestInstructions} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Send reset link</Text>}
          </TouchableOpacity>
          {requestSent && <Text style={styles.hint}>If an account exists for that email, reset instructions have been sent. Open the link in your email; if the app does not open automatically, paste the token from the link below.</Text>}
          <Text style={styles.label}>Reset token</Text>
          <TextInput
            accessibilityLabel="Reset token"
            style={styles.input}
            value={token}
            onChangeText={setToken}
            placeholder="Paste the token from your reset link"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading}
          />
          <Text style={styles.label}>New password</Text>
          <PasswordInput
            value={password}
            onChangeText={setPassword}
            placeholder="At least 6 characters"
            wrapperStyle={styles.passwordWrapper}
            inputStyle={styles.passwordField}
            toggleStyle={styles.toggle}
          />
          <Text style={styles.label}>Confirm new password</Text>
          <PasswordInput
            value={confirmation}
            onChangeText={setConfirmation}
            placeholder="Re-enter your new password"
            wrapperStyle={styles.passwordWrapper}
            inputStyle={styles.passwordField}
            toggleStyle={styles.toggle}
          />
          <TouchableOpacity style={[styles.button, loading && styles.disabled]} onPress={resetPassword} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Update password</Text>}
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.navigate('Login')}>
            <Text style={styles.link}>Back to login</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f9fafb' },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 420, backgroundColor: '#fff', borderRadius: 12, padding: 22, elevation: 2 },
  eyebrow: { color: '#b8860b', fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 6 },
  title: { color: '#111827', fontSize: 24, fontWeight: '800', marginBottom: 8 },
  description: { color: '#4b5563', fontSize: 14, lineHeight: 20, marginBottom: 16 },
  label: { color: '#374151', fontSize: 13, fontWeight: '700', marginBottom: 6, marginTop: 6 },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 11, marginBottom: 10, color: '#111827', backgroundColor: '#fff' },
  passwordWrapper: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, paddingHorizontal: 12, height: 46, marginBottom: 10 },
  passwordField: { color: '#111827', fontSize: 14, paddingVertical: 0 },
  toggle: { paddingLeft: 12, paddingVertical: 8 },
  button: { minHeight: 46, backgroundColor: '#2563eb', borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 12 },
  buttonText: { color: '#fff', fontWeight: '800' },
  disabled: { opacity: 0.6 },
  hint: { color: '#166534', backgroundColor: '#f0fdf4', padding: 10, borderRadius: 8, fontSize: 13, lineHeight: 18, marginBottom: 8 },
  link: { color: '#2563eb', textAlign: 'center', fontWeight: '700', paddingVertical: 8 },
});

export default PasswordReset;
