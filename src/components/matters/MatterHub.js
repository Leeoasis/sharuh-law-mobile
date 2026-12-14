import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Toast from 'react-native-toast-message';
import api from '../../api/axiosInstance';

const CASE_TYPES = ['Criminal Law', 'Family Law', 'Corporate Law', 'Intellectual Property', 'Labor'];
const COURTS = [
  'CCMA/Bargaining Council (Arbitration)',
  'District Magistrate Court',
  'Regional Magistrate Court',
  'High Court/Labour Court',
  'Supreme Court of Appeal/Labour Appeal Court',
  'Constitutional Court',
];
const SECTIONS = ['Overview', 'Practitioners & quotes', 'Documents', 'Messages', 'Tasks', 'Dates', 'Payments', 'Activity'];
const errorMessage = (error) =>
  error.response?.data?.errors?.join(', ') ||
  error.response?.data?.error ||
  error.response?.data?.message ||
  error.message ||
  'Unable to complete this action.';
const currency = (cents) => cents == null ? 'Quote required' : `R ${(Number(cents) / 100).toFixed(2)}`;
const localDateTime = (value) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

function Field({ label, value, onChangeText, multiline, keyboardType, placeholder }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[styles.input, multiline && styles.multiline]}
        value={String(value ?? '')}
        onChangeText={onChangeText}
        multiline={multiline}
        keyboardType={keyboardType}
        placeholder={placeholder}
        placeholderTextColor="#9ca3af"
      />
    </View>
  );
}

function ActionButton({ title, onPress, disabled, secondary, danger }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        secondary && styles.secondaryButton,
        danger && styles.dangerButton,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>{title}</Text>
    </TouchableOpacity>
  );
}

function Card({ children }) {
  return <View style={styles.card}>{children}</View>;
}

function Empty({ children }) {
  return <Text style={styles.empty}>{children}</Text>;
}

export default function MatterHub({ user, initialMatterId, practice }) {
  const [matters, setMatters] = useState([]);
  const [services, setServices] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [workspace, setWorkspace] = useState(null);
  const [messages, setMessages] = useState([]);
  const [matches, setMatches] = useState([]);
  const [section, setSection] = useState('Overview');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [intake, setIntake] = useState({
    title: '',
    description: '',
    case_type: '',
    court: '',
    language: '',
    budget: '',
    consultation_preference: 'either',
    service_id: '',
  });
  const [nextAction, setNextAction] = useState('');
  const [task, setTask] = useState({ title: '', description: '', due_date: '', priority: 'normal', assignee_id: '' });
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [date, setDate] = useState({ title: '', kind: 'consultation', starts_at: '', notes: '' });
  const [editingDateId, setEditingDateId] = useState(null);
  const [message, setMessage] = useState('');
  const [disputeText, setDisputeText] = useState('');

  const loadMatters = useCallback(async () => {
    if (!user?.id) return [];
    const url = user.role === 'admin' ? '/admin-cases' : `/users/${user.id}/cases`;
    const response = await api.get(url);
    setMatters(response.data);
    return response.data;
  }, [user?.id, user?.role]);

  const loadWorkspace = useCallback(async (id) => {
    if (!id) {
      setWorkspace(null);
      setMessages([]);
      return;
    }
    const response = await api.get(`/cases/${id}/workspace`, practice ? { params: { workspace: 'practice' } } : undefined);
    setWorkspace(response.data);
    setNextAction(response.data.matter.next_action || '');
    if (user.role !== 'admin') {
      const messageResponse = await api.get(`/cases/${id}/messages`);
      setMessages(messageResponse.data);
    } else {
      setMessages([]);
    }
  }, [practice, user.role]);

  const refresh = useCallback(async () => {
    setError('');
    const currentMatters = await loadMatters();
    const nextId = currentMatters.some((item) => String(item.id) === String(selectedId))
      ? selectedId
      : currentMatters[0]?.id;
    setSelectedId(nextId ? String(nextId) : '');
    await loadWorkspace(nextId);
  }, [loadMatters, loadWorkspace, selectedId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadMatters(),
      user.role === 'client' ? api.get('/services') : Promise.resolve({ data: [] }),
    ]).then(([loadedMatters, serviceResponse]) => {
      if (!active) return;
      setServices(serviceResponse.data);
      const preferred = loadedMatters.find((item) => String(item.id) === String(initialMatterId));
      const firstId = preferred?.id || loadedMatters[0]?.id;
      setSelectedId(firstId ? String(firstId) : '');
      return firstId ? loadWorkspace(firstId) : undefined;
    }).catch((failure) => {
      if (active) setError(errorMessage(failure));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [initialMatterId, loadMatters, loadWorkspace, user.role]);

  const run = async (action, reload = true) => {
    setBusy(true);
    setError('');
    try {
      await action();
      if (reload) {
        await loadWorkspace(selectedId);
        await loadMatters();
      }
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const createMatter = async () => {
    if (!termsAccepted) {
      setError('Accept the public-user terms before submitting.');
      return;
    }
    await run(async () => {
      const response = await api.post(`/users/${user.id}/cases`, {
        case: { ...intake, public_user_terms_accepted: true },
      });
      setIntake({
        title: '', description: '', case_type: '', court: '', language: '',
        budget: '', consultation_preference: 'either', service_id: '',
      });
      setTermsAccepted(false);
      setSelectedId(String(response.data.id));
      await loadMatters();
      await loadWorkspace(response.data.id);
      Toast.show({ type: 'success', text1: 'Matter created' });
    }, false);
  };

  const selectMatter = async (id) => {
    setSelectedId(String(id));
    setSection('Overview');
    setWorkspace(null);
    setMatches([]);
    setEditingTaskId(null);
    setTask({ title: '', description: '', due_date: '', priority: 'normal', assignee_id: '' });
    setEditingDateId(null);
    setDate({ title: '', kind: 'consultation', starts_at: '', notes: '' });
    setError('');
    setLoading(true);
    try {
      await loadWorkspace(id);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setLoading(false);
    }
  };

  const uploadDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/png', 'image/jpeg'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      if (file.size && file.size > 10 * 1024 * 1024) {
        setError('Choose a document no larger than 10 MB.');
        return;
      }
      await run(async () => {
        const body = new FormData();
        body.append('file', {
          uri: file.uri,
          name: file.name || 'matter-document',
          type: file.mimeType || 'application/octet-stream',
        });
        await api.post(`/cases/${selectedId}/documents`, body);
        Toast.show({ type: 'success', text1: 'Document uploaded' });
      });
    } catch (failure) {
      setError(errorMessage(failure));
    }
  };

  const downloadDocument = async (document) => {
    try {
      const path = document.download_path;
      if (Platform.OS === 'web') {
        const response = await api.get(path, { responseType: 'blob' });
        const url = URL.createObjectURL(response.data);
        const link = window.document.createElement('a');
        link.href = url;
        link.download = document.filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      if (!(await Sharing.isAvailableAsync())) throw new Error('Document sharing is unavailable on this device');
      const token = await AsyncStorage.getItem('token');
      if (!token) throw new Error('Sign in again to view documents');
      const destination = `${FileSystem.cacheDirectory}matter-${Date.now()}-${document.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      try {
        const response = await FileSystem.downloadAsync(
          `${api.defaults.baseURL.replace(/\/$/, '')}${path}`,
          destination,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (response.status !== 200) throw new Error('You cannot access this document');
        await Sharing.shareAsync(response.uri);
      } finally {
        await FileSystem.deleteAsync(destination, { idempotent: true });
      }
    } catch (failure) {
      setError(errorMessage(failure));
    }
  };

  const content = () => {
    if (!workspace) {
      if (user.role !== 'client') return <Empty>Select a matter to review its workspace.</Empty>;
      return (
        <View>
          <Text style={styles.heading}>Create a legal matter</Text>
          <Field label="Matter title" value={intake.title} onChangeText={(value) => setIntake({ ...intake, title: value })} />
          <Field label="Facts and assistance needed" value={intake.description} onChangeText={(value) => setIntake({ ...intake, description: value })} multiline />
          <Text style={styles.label}>Case type</Text>
          <View style={styles.picker}><Picker selectedValue={intake.case_type} onValueChange={(value) => setIntake({ ...intake, case_type: value })}>
            <Picker.Item label="Select a case type" value="" />
            {CASE_TYPES.map((value) => <Picker.Item key={value} label={value} value={value} />)}
          </Picker></View>
          <Text style={styles.label}>Preferred court</Text>
          <View style={styles.picker}><Picker selectedValue={intake.court} onValueChange={(value) => setIntake({ ...intake, court: value })}>
            <Picker.Item label="Select a preferred court" value="" />
            {COURTS.map((value) => <Picker.Item key={value} label={value} value={value} />)}
          </Picker></View>
          <Field label="Preferred language" value={intake.language} onChangeText={(value) => setIntake({ ...intake, language: value })} />
          <Field label="Budget (ZAR)" value={intake.budget} onChangeText={(value) => setIntake({ ...intake, budget: value })} keyboardType="numeric" />
          <Text style={styles.label}>Consultation preference</Text>
          <View style={styles.picker}><Picker selectedValue={intake.consultation_preference} onValueChange={(value) => setIntake({ ...intake, consultation_preference: value })}>
            {['either', 'remote', 'physical'].map((value) => <Picker.Item key={value} label={value} value={value} />)}
          </Picker></View>
          <Text style={styles.label}>Required service</Text>
          <View style={styles.picker}><Picker selectedValue={String(intake.service_id)} onValueChange={(value) => setIntake({ ...intake, service_id: value })}>
            <Picker.Item label="General assistance" value="" />
            {services.map((service) => <Picker.Item key={service.id} label={service.name} value={String(service.id)} />)}
          </Picker></View>
          <TouchableOpacity
            accessibilityRole="checkbox"
            accessibilityState={{ checked: termsAccepted }}
            style={styles.checkboxRow}
            onPress={() => setTermsAccepted((accepted) => !accepted)}
          >
            <View style={[styles.checkbox, termsAccepted && styles.checkboxChecked]} />
            <Text style={styles.body}>I accept the public-user engagement terms.</Text>
          </TouchableOpacity>
          <ActionButton title="Create matter" disabled={busy} onPress={createMatter} />
        </View>
      );
    }

    const { matter, tasks, dates, documents, quotations, payments, activity } = workspace;
    const editable = matter.status !== 'closed';
    const client = Number(user.id) === Number(matter.client_id);
    const saveWorkspace = (fields) => run(() => api.patch(`/cases/${selectedId}/workspace`, { matter: fields }));
    switch (section) {
      case 'Overview':
        return (
          <View>
            <Text style={styles.heading}>{matter.title}</Text>
            <Text style={styles.meta}>{matter.case_type || 'General assistance'} · {matter.status} · {matter.urgency || 'Normal priority'}</Text>
            <Text style={styles.body}>{matter.description}</Text>
            <Card>
              <Text style={styles.cardTitle}>Matter details</Text>
              <Text style={styles.meta}>Client: {workspace.client?.name || '—'}</Text>
              <Text style={styles.meta}>Practitioner: {workspace.practitioner?.name || 'Awaiting selection'}</Text>
              <Text style={styles.meta}>Court: {matter.court || 'Not specified'}</Text>
              <Text style={styles.meta}>Location: {matter.location || 'Not specified'}</Text>
              <Text style={styles.meta}>Next action: {matter.next_action || 'Not set'}</Text>
              {editable && <><Field label="Update next action" value={nextAction} onChangeText={setNextAction} /><ActionButton title="Save next action" disabled={busy} onPress={() => saveWorkspace({ next_action: nextAction })} /></>}
            </Card>
            <Card>
              <Text style={styles.cardTitle}>Matter dispute</Text>
              <Text style={styles.meta}>Status: {matter.dispute_status || 'none'}</Text>
              {!!matter.dispute_reason && <Text style={styles.body}>{matter.dispute_reason}</Text>}
              {!!matter.dispute_resolution && <Text style={styles.body}>Resolution: {matter.dispute_resolution}</Text>}
              {matter.dispute_status !== 'open' && <><Field label="Describe the dispute" value={disputeText} onChangeText={setDisputeText} multiline /><ActionButton title="Request administrator review" disabled={busy || !disputeText.trim()} onPress={() => run(() => api.post(`/cases/${selectedId}/dispute`, { dispute: { reason: disputeText } }))} /></>}
              {matter.dispute_status === 'open' && user.role === 'admin' && <><Field label="Resolution details" value={disputeText} onChangeText={setDisputeText} multiline /><ActionButton title="Resolve dispute" disabled={busy || !disputeText.trim()} onPress={() => run(() => api.patch(`/cases/${selectedId}/dispute`, { dispute: { resolution: disputeText } }))} /></>}
            </Card>
            {editable && <ActionButton title="Close matter" danger onPress={() => Alert.alert('Close matter?', 'The workspace will become read-only.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Close matter', style: 'destructive', onPress: () => saveWorkspace({ status: 'closed' }) },
            ])} />}
          </View>
        );
      case 'Practitioners & quotes':
        return (
          <View>
            {client && matter.status === 'open' && <ActionButton title="Find matching practitioners" disabled={busy} onPress={() => run(async () => {
              const response = await api.get(`/cases/${selectedId}/matches`);
              setMatches(response.data);
            }, false)} />}
            {matches.map((practitioner) => (
              <Card key={practitioner.id}>
                <Text style={styles.cardTitle}>{practitioner.name}</Text>
                <Text style={styles.meta}>{practitioner.designation || practitioner.firm || 'Legal practitioner'}</Text>
                <Text style={styles.meta}>{practitioner.areas_of_expertise || 'Expertise not provided'}</Text>
                <Text style={styles.meta}>{practitioner.match_reasons?.join(' · ')}</Text>
                <ActionButton title="Request quotation" disabled={busy || quotations.some((quote) => quote.lawyer_id === practitioner.id)} onPress={() => run(() => api.post(`/cases/${selectedId}/quotations`, { lawyer_id: practitioner.id }))} />
              </Card>
            ))}
            <Text style={styles.cardTitle}>Quotations</Text>
            {!quotations.length && <Empty>No quotations yet.</Empty>}
            {quotations.map((quote) => (
              <Card key={quote.id}>
                <Text style={styles.cardTitle}>{quote.lawyer_name}</Text>
                <Text style={styles.meta}>{quote.status} · {currency(quote.amount_cents)}</Text>
                <Text style={styles.body}>{quote.proposal || 'No proposal submitted yet.'}</Text>
                {!!quote.valid_until && <Text style={styles.meta}>Valid until {quote.valid_until}</Text>}
                {client && matter.status === 'open' && quote.status === 'proposed' && <ActionButton title="Accept quotation" disabled={busy} onPress={() => Alert.alert('Accept quotation?', `This selects ${quote.lawyer_name} for ${currency(quote.amount_cents)}.`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Accept', onPress: () => run(() => api.post(`/cases/${selectedId}/quotations/${quote.id}/accept`)) },
                ])} />}
              </Card>
            ))}
            {workspace.practitioner && <Card><Text style={styles.cardTitle}>Assigned practitioner</Text><Text style={styles.body}>{workspace.practitioner.name}</Text></Card>}
          </View>
        );
      case 'Documents':
        return (
          <View>
            {editable && <ActionButton title="Upload document (PDF, PNG or JPEG)" disabled={busy} onPress={uploadDocument} />}
            {!documents.length && <Empty>No documents uploaded.</Empty>}
            {documents.map((document) => (
              <Card key={document.id}>
                <Text style={styles.cardTitle}>{document.filename}</Text>
                <Text style={styles.meta}>{Math.ceil(document.byte_size / 1024)} KB</Text>
                <ActionButton title="Download / share" onPress={() => downloadDocument(document)} />
                {editable && <ActionButton title="Remove document" danger disabled={busy} onPress={() => Alert.alert('Remove document?', document.filename, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Remove', style: 'destructive', onPress: () => run(() => api.delete(`/cases/${selectedId}/documents/${document.id}`)) },
                ])} />}
              </Card>
            ))}
          </View>
        );
      case 'Messages':
        return (
          <View>
            {user.role === 'admin' ? <Empty>Participant correspondence is available to the client and assigned practitioner.</Empty> : <>
              {!messages.length && <Empty>No messages yet.</Empty>}
              {messages.map((entry) => <Card key={entry.id}><Text style={styles.body}>{entry.content}</Text><Text style={styles.meta}>{new Date(entry.created_at).toLocaleString()}</Text></Card>)}
              {editable && workspace.practitioner && <><Field label="Message" value={message} onChangeText={setMessage} multiline /><ActionButton title="Send message" disabled={busy || !message.trim()} onPress={() => run(async () => {
                await api.post(`/cases/${selectedId}/messages`, { message: { content: message.trim() } });
                setMessage('');
              })} /></>}
              {!workspace.practitioner && <Empty>Messaging becomes available when a practitioner is assigned.</Empty>}
            </>}
          </View>
        );
      case 'Tasks': {
        const participants = [
          { value: '', label: 'Unassigned' },
          ...(workspace.client ? [{ value: String(workspace.client.id), label: workspace.client.name }] : []),
          ...(workspace.practitioner ? [{ value: String(workspace.practitioner.id), label: workspace.practitioner.name }] : []),
        ];
        return (
          <View>
            {tasks.map((item) => <Card key={item.id}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              {!!item.description && <Text style={styles.body}>{item.description}</Text>}
              <Text style={styles.meta}>Due: {item.due_date || 'Not set'} · {item.priority || 'normal'} · {participants.find((person) => person.value === String(item.assignee_id || ''))?.label || 'Unassigned'}</Text>
              <View style={styles.picker}><Picker enabled={editable && !busy} selectedValue={item.status} onValueChange={(status) => run(() => api.patch(`/cases/${selectedId}/tasks/${item.id}`, { task: { status } }))}>
                {['pending', 'in_progress', 'completed'].map((status) => <Picker.Item key={status} label={status.replace('_', ' ')} value={status} />)}
              </Picker></View>
              {editable && <ActionButton title="Edit task details" secondary disabled={busy} onPress={() => {
                setEditingTaskId(item.id);
                setTask({ title: item.title, description: item.description || '', due_date: item.due_date || '', priority: item.priority || 'normal', assignee_id: String(item.assignee_id || '') });
              }} />}
            </Card>)}
            {!tasks.length && <Empty>No tasks yet.</Empty>}
            {editable && <Card>
              <Text style={styles.cardTitle}>{editingTaskId ? 'Edit task' : 'Create task'}</Text>
              <Field label="Task title" value={task.title} onChangeText={(value) => setTask({ ...task, title: value })} />
              <Field label="Description" value={task.description} onChangeText={(value) => setTask({ ...task, description: value })} multiline />
              <Field label="Due date (YYYY-MM-DD)" value={task.due_date} onChangeText={(value) => setTask({ ...task, due_date: value })} placeholder="2026-12-31" />
              <Text style={styles.label}>Assignee</Text>
              <View style={styles.picker}><Picker selectedValue={task.assignee_id} onValueChange={(value) => setTask({ ...task, assignee_id: value })}>
                {participants.map((person) => <Picker.Item key={person.value || 'unassigned'} label={person.label} value={person.value} />)}
              </Picker></View>
              <Text style={styles.label}>Priority</Text>
              <View style={styles.picker}><Picker selectedValue={task.priority} onValueChange={(value) => setTask({ ...task, priority: value })}>
                {['low', 'normal', 'high', 'urgent'].map((value) => <Picker.Item key={value} label={value} value={value} />)}
              </Picker></View>
              <ActionButton title={editingTaskId ? 'Save task' : 'Add task'} disabled={busy || !task.title.trim()} onPress={() => run(async () => {
                const values = { ...task, assignee_id: task.assignee_id || null, due_date: task.due_date || null };
                if (editingTaskId) await api.patch(`/cases/${selectedId}/tasks/${editingTaskId}`, { task: values });
                else await api.post(`/cases/${selectedId}/tasks`, { task: values });
                setEditingTaskId(null);
                setTask({ title: '', description: '', due_date: '', priority: 'normal', assignee_id: '' });
              })} />
              {editingTaskId && <ActionButton title="Cancel edit" secondary onPress={() => {
                setEditingTaskId(null);
                setTask({ title: '', description: '', due_date: '', priority: 'normal', assignee_id: '' });
              }} />}
            </Card>}
          </View>
        );
      }
      case 'Dates':
        return (
          <View>
            {dates.map((item) => <Card key={item.id}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.meta}>{item.kind} · {new Date(item.starts_at).toLocaleString()}</Text>
              {!!item.notes && <Text style={styles.body}>{item.notes}</Text>}
              {editable && <ActionButton title="Edit date" secondary disabled={busy} onPress={() => {
                setEditingDateId(item.id);
                setDate({ title: item.title, kind: item.kind, starts_at: localDateTime(item.starts_at), notes: item.notes || '' });
              }} />}
            </Card>)}
            {!dates.length && <Empty>No important dates yet.</Empty>}
            {editable && <Card>
              <Text style={styles.cardTitle}>{editingDateId ? 'Edit important date' : 'Add important date'}</Text>
              <Field label="Date title" value={date.title} onChangeText={(value) => setDate({ ...date, title: value })} />
              <Text style={styles.label}>Type</Text>
              <View style={styles.picker}><Picker selectedValue={date.kind} onValueChange={(value) => setDate({ ...date, kind: value })}>
                {['consultation', 'court', 'filing', 'document', 'appointment', 'custom'].map((value) => <Picker.Item key={value} label={value} value={value} />)}
              </Picker></View>
              <Field label="Date and time (local)" value={date.starts_at} onChangeText={(value) => setDate({ ...date, starts_at: value })} placeholder="2026-12-31T14:30" />
              <Field label="Notes" value={date.notes} onChangeText={(value) => setDate({ ...date, notes: value })} multiline />
              <ActionButton title={editingDateId ? 'Save date' : 'Add date'} disabled={busy || !date.title.trim() || !date.starts_at} onPress={() => run(async () => {
                const values = { ...date, starts_at: new Date(date.starts_at).toISOString() };
                if (editingDateId) await api.patch(`/cases/${selectedId}/dates/${editingDateId}`, { date: values });
                else await api.post(`/cases/${selectedId}/dates`, { date: values });
                setEditingDateId(null);
                setDate({ title: '', kind: 'consultation', starts_at: '', notes: '' });
              })} />
              {editingDateId && <ActionButton title="Cancel edit" secondary onPress={() => {
                setEditingDateId(null);
                setDate({ title: '', kind: 'consultation', starts_at: '', notes: '' });
              }} />}
            </Card>}
          </View>
        );
      case 'Payments':
        return (
          <View>
            {!!workspace.accounting_invoices?.length && workspace.accounting_invoices.map((invoice) => (
              <Card key={`invoice-${invoice.id}`}>
                <Text style={styles.cardTitle}>{invoice.number}</Text>
                <Text style={styles.meta}>{currency(invoice.total_cents)} · {invoice.status} · Outstanding {currency(invoice.outstanding_cents)}</Text>
                <Text style={styles.meta}>Due {invoice.due_on || 'not specified'}</Text>
                <ActionButton title="Download invoice" onPress={() => downloadDocument({ download_path: invoice.download_path, filename: `${invoice.number}.pdf` })} />
              </Card>
            ))}
            {user.role === 'lawyer' && <Text style={styles.helper}>Create and manage practice invoices in Virtual Accountant.</Text>}
            {!payments.length && <Empty>No payment records available.</Empty>}
            {payments.map((payment) => <Card key={payment.id}>
              <Text style={styles.cardTitle}>{payment.invoice_number || payment.provider}</Text>
              <Text style={styles.body}>{payment.description}</Text>
              <Text style={styles.meta}>{currency(payment.amount_cents)} · {payment.status} · Due {payment.due_date || 'not set'}</Text>
            </Card>)}
          </View>
        );
      case 'Activity':
        return !activity.length ? <Empty>No recorded activity yet.</Empty> : activity.map((entry) => (
          <Card key={entry.id}>
            <Text style={styles.body}>{entry.description}</Text>
            <Text style={styles.meta}>{new Date(entry.created_at).toLocaleString()}</Text>
          </Card>
        ));
      default:
        return null;
    }
  };

  return (
    <View style={styles.screen}>
      <Text style={styles.heading}>Matter workspace</Text>
      <Text style={styles.helper}>Manage matter details, practitioners, documents, messages, tasks and dates.</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {loading && !matters.length ? <ActivityIndicator size="large" color="#f59e0b" /> : <>
        {!!matters.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.matterList}>
          {matters.map((item) => (
            <TouchableOpacity key={item.id} onPress={() => selectMatter(item.id)} style={[styles.matterChip, String(item.id) === selectedId && styles.selectedChip]}>
              <Text style={[styles.chipTitle, String(item.id) === selectedId && styles.selectedChipTitle]}>{item.title || `Matter #${item.id}`}</Text>
              <Text style={[styles.chipMeta, String(item.id) === selectedId && styles.selectedChipTitle]}>{item.status}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>}
        {!!workspace && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sections}>
          {SECTIONS.map((item) => <TouchableOpacity key={item} onPress={() => setSection(item)} style={[styles.sectionChip, section === item && styles.selectedSection]}>
            <Text style={[styles.sectionText, section === item && styles.selectedSectionText]}>{item}</Text>
          </TouchableOpacity>)}
        </ScrollView>}
        <View>
          {busy && <ActivityIndicator color="#f59e0b" />}
          {content()}
        </View>
        {!!selectedId && <ActionButton title="Refresh workspace" secondary disabled={busy} onPress={refresh} />}
      </>}
    </View>
  );
}

export function QuotationInbox() {
  const [quotes, setQuotes] = useState([]);
  const [proposals, setProposals] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const response = await api.get('/api/quotation_requests');
    setQuotes(response.data);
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

  const updateProposal = (id, field, value) => {
    setProposals((current) => ({ ...current, [id]: { ...current[id], [field]: value } }));
  };

  const submit = async (quote) => {
    const initial = {
      amount_cents: quote.amount_cents || '',
      proposal: quote.proposal || '',
      valid_until: quote.valid_until || '',
    };
    const proposal = { ...initial, ...proposals[quote.id] };
    setBusyId(quote.id);
    setError('');
    try {
      await api.patch(`/cases/${quote.case_id}/quotations/${quote.id}`, { quotation: proposal });
      await load();
      Toast.show({ type: 'success', text1: 'Quotation submitted' });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View>
      <Text style={styles.heading}>Quotation requests</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator color="#f59e0b" /> : !quotes.length ? <Empty>No quotation requests yet. Keep your practice profile current to appear in matching results.</Empty> : quotes.map((quote) => {
        const proposal = {
          amount_cents: quote.amount_cents || '',
          proposal: quote.proposal || '',
          valid_until: quote.valid_until || '',
          ...proposals[quote.id],
        };
        return (
          <Card key={quote.id}>
            <Text style={styles.cardTitle}>{quote.case_title}</Text>
            <Text style={styles.body}>{quote.intake?.description}</Text>
            <Text style={styles.meta}>{[quote.intake?.case_type, quote.intake?.location, quote.intake?.urgency, quote.intake?.consultation_preference].filter(Boolean).join(' · ')}</Text>
            <Text style={styles.meta}>Status: {quote.status} · {currency(quote.amount_cents)}</Text>
            {['requested', 'proposed'].includes(quote.status) && <>
              <Field label="Total fee (ZAR cents)" value={proposal.amount_cents} onChangeText={(value) => updateProposal(quote.id, 'amount_cents', value)} keyboardType="numeric" />
              <Field label="Valid until (YYYY-MM-DD)" value={proposal.valid_until} onChangeText={(value) => updateProposal(quote.id, 'valid_until', value)} placeholder="2026-12-31" />
              <Field label="Scope, deliverables and terms" value={proposal.proposal} onChangeText={(value) => updateProposal(quote.id, 'proposal', value)} multiline />
              <ActionButton title={busyId === quote.id ? 'Submitting…' : 'Submit quotation'} disabled={busyId !== null || !proposal.amount_cents || !proposal.valid_until || !proposal.proposal.trim()} onPress={() => submit(quote)} />
            </>}
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  heading: { color: '#111827', fontSize: 24, fontWeight: '900', marginBottom: 8 },
  helper: { color: '#6b7280', fontSize: 14, lineHeight: 20, marginBottom: 12 },
  error: { color: '#b91c1c', backgroundColor: '#fee2e2', padding: 10, borderRadius: 8, marginBottom: 12 },
  matterList: { gap: 8, paddingVertical: 6 },
  matterChip: { maxWidth: 240, minWidth: 130, padding: 12, borderRadius: 12, backgroundColor: 'white', borderWidth: 1, borderColor: '#d1d5db' },
  selectedChip: { backgroundColor: '#111827', borderColor: '#111827' },
  chipTitle: { color: '#111827', fontWeight: '800' },
  chipMeta: { color: '#6b7280', fontSize: 12, marginTop: 4, textTransform: 'capitalize' },
  selectedChipTitle: { color: '#fbbf24' },
  sections: { gap: 8, paddingVertical: 10 },
  sectionChip: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 20, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: 'white' },
  selectedSection: { backgroundColor: '#f59e0b', borderColor: '#f59e0b' },
  sectionText: { color: '#374151', fontSize: 12, fontWeight: '800' },
  selectedSectionText: { color: '#111827' },
  field: { marginBottom: 12 },
  label: { color: '#374151', fontSize: 13, fontWeight: '700', marginBottom: 6 },
  input: { backgroundColor: 'white', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: '#111827', fontSize: 15 },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  picker: { backgroundColor: 'white', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, marginBottom: 12, overflow: 'hidden' },
  button: { backgroundColor: '#f59e0b', borderRadius: 9, paddingVertical: 11, paddingHorizontal: 14, alignItems: 'center', marginVertical: 5 },
  secondaryButton: { backgroundColor: '#e5e7eb' },
  dangerButton: { backgroundColor: '#dc2626' },
  disabled: { opacity: 0.5 },
  buttonText: { color: 'white', fontWeight: '800' },
  secondaryButtonText: { color: '#1f2937' },
  card: { backgroundColor: 'white', borderRadius: 12, padding: 14, marginBottom: 10, borderColor: '#e5e7eb', borderWidth: 1 },
  cardTitle: { color: '#111827', fontWeight: '800', fontSize: 16 },
  meta: { color: '#6b7280', marginTop: 6, lineHeight: 19 },
  body: { color: '#374151', fontSize: 15, lineHeight: 21, marginTop: 8 },
  empty: { color: '#6b7280', textAlign: 'center', paddingVertical: 24 },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 12 },
  checkbox: { width: 22, height: 22, borderWidth: 2, borderColor: '#9ca3af', borderRadius: 5 },
  checkboxChecked: { borderColor: '#059669', backgroundColor: '#059669' },
});
