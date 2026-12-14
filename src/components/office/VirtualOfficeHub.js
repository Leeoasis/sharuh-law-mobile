import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api from '../../api/axiosInstance';

const KINDS = {
  reception: 'Reception',
  appointment: 'Appointments',
  task: 'Follow-ups',
  call: 'Call centre',
};
const STATUSES = {
  reception: ['pending', 'in_progress', 'completed', 'cancelled'],
  appointment: ['pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show'],
  task: ['pending', 'in_progress', 'completed', 'cancelled'],
  call: ['pending', 'in_progress', 'callback', 'completed', 'cancelled'],
};
const PRIORITIES = ['normal', 'high', 'urgent'];
const OUTCOMES = ['answered', 'no_answer', 'voicemail', 'busy', 'wrong_number'];
const messageFor = (error) =>
  error.response?.data?.errors?.join(', ') ||
  error.response?.data?.error ||
  error.response?.data?.message ||
  error.message ||
  'Unable to complete this action.';
const localInputTime = (value) => {
  if (!value) return '';
  const date = new Date(new Date(value).getTime() + 2 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 16);
};
const displayTime = (value) => value
  ? new Date(value).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg', dateStyle: 'medium', timeStyle: 'short' })
  : 'Not set';
const createRequestKey = () => `mobile-${Date.now()}-${Math.random().toString(36).slice(2)}`;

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

function Select({ label, value, onChange, options }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.picker}>
        <Picker selectedValue={String(value ?? '')} onValueChange={onChange}>
          {options.map((option) => (
            <Picker.Item key={String(option.value)} label={option.label} value={String(option.value)} />
          ))}
        </Picker>
      </View>
    </View>
  );
}

function Button({ title, onPress, disabled, secondary, danger }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, secondary && styles.secondaryButton, danger && styles.dangerButton, disabled && styles.disabled]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>{title}</Text>
    </TouchableOpacity>
  );
}

function OfficeItemForm({ office, kind, allowKindChange, item, onSave, onCancel, busy }) {
  const [recordKind, setRecordKind] = useState(item?.kind || (kind === 'all' ? 'reception' : kind));
  const [values, setValues] = useState({
    title: '',
    status: 'pending',
    priority: 'normal',
    contact_name: '',
    phone: '',
    email: '',
    notes: '',
    assignee_id: '',
    case_id: '',
    direction: 'inbound',
    outcome: '',
    duration_seconds: '',
    due_at: '',
    starts_at: '',
    ends_at: '',
    ...item,
    due_at: localInputTime(item?.due_at),
    starts_at: localInputTime(item?.starts_at),
    ends_at: localInputTime(item?.ends_at),
  });
  const [formError, setFormError] = useState('');
  const set = (key) => (value) => setValues((current) => ({ ...current, [key]: value }));
  const update = () => {
    if (!values.title.trim()) {
      setFormError('Enter a subject for this record.');
      return;
    }
    if (recordKind === 'appointment' && (!values.assignee_id || !values.starts_at || !values.ends_at)) {
      setFormError('Appointments need an assignee, start time, and end time.');
      return;
    }
    if (recordKind === 'call' && values.status === 'callback' && !values.due_at) {
      setFormError('Add a due time for this callback.');
      return;
    }
    if (recordKind === 'call' && values.status === 'completed' && !values.outcome) {
      setFormError('Record the call outcome before completing it.');
      return;
    }
    const payload = {
      ...values,
      kind: recordKind,
      request_key: item?.request_key || createRequestKey(),
      ...(item ? { lock_version: item.lock_version } : {}),
    };
    try {
      for (const key of ['starts_at', 'ends_at', 'due_at']) {
        if (!payload[key]) {
          payload[key] = null;
          continue;
        }
        const timestamp = new Date(`${payload[key]}:00+02:00`);
        if (Number.isNaN(timestamp.getTime())) throw new Error('Enter valid office dates and times.');
        payload[key] = timestamp.toISOString();
      }
    } catch (failure) {
      setFormError(messageFor(failure));
      return;
    }
    for (const key of ['assignee_id', 'case_id', 'duration_seconds']) {
      if (payload[key] === '') payload[key] = null;
    }
    onSave(payload);
  };

  return (
    <View style={styles.form}>
      <Text style={styles.cardTitle}>{item ? 'Edit office record' : `New ${KINDS[recordKind].toLowerCase()} record`}</Text>
      <Text style={styles.helper}>Office notes are visible to all office members. Enter times in South African Standard Time (UTC+2).</Text>
      {!!formError && <Text accessibilityRole="alert" style={styles.error}>{formError}</Text>}
      {allowKindChange && !item && <Select label="Record type" value={recordKind} onChange={(value) => {
        setRecordKind(value);
        setValues((current) => ({ ...current, status: 'pending' }));
      }} options={Object.entries(KINDS).map(([value, label]) => ({ value, label }))} />}
      <Field label="Subject" value={values.title} onChangeText={set('title')} />
      <Select label="Status" value={values.status} onChange={set('status')} options={STATUSES[recordKind].map((value) => ({ value, label: value.replaceAll('_', ' ') }))} />
      <Select label="Priority" value={values.priority} onChange={set('priority')} options={PRIORITIES.map((value) => ({ value, label: value }))} />
      <Select label="Assigned to" value={values.assignee_id} onChange={set('assignee_id')} options={[{ value: '', label: 'Unassigned' }, ...office.team.map((person) => ({ value: person.id, label: person.name }))]} />
      <Field label="Contact name" value={values.contact_name} onChangeText={set('contact_name')} />
      <Field label="Phone" value={values.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
      <Field label="Contact email" value={values.email} onChangeText={set('email')} keyboardType="email-address" />
      <Field label="Follow-up due (SAST)" value={values.due_at} onChangeText={set('due_at')} placeholder="YYYY-MM-DDTHH:mm" />
      {recordKind === 'appointment' && <>
        <Field label="Starts (SAST)" value={values.starts_at} onChangeText={set('starts_at')} placeholder="YYYY-MM-DDTHH:mm" />
        <Field label="Ends (SAST)" value={values.ends_at} onChangeText={set('ends_at')} placeholder="YYYY-MM-DDTHH:mm" />
      </>}
      {recordKind === 'call' && <>
        <Select label="Call direction" value={values.direction} onChange={set('direction')} options={['inbound', 'outbound'].map((value) => ({ value, label: value }))} />
        <Select label="Call outcome" value={values.outcome} onChange={set('outcome')} options={[{ value: '', label: 'Not recorded' }, ...OUTCOMES.map((value) => ({ value, label: value.replaceAll('_', ' ') }))]} />
        <Field label="Duration (seconds)" value={values.duration_seconds} onChangeText={set('duration_seconds')} keyboardType="numeric" />
      </>}
      {office.owner && <Select label="Linked matter" value={values.case_id} onChange={set('case_id')} options={[{ value: '', label: 'No linked matter' }, ...office.matters.map((matter) => ({ value: matter.id, label: matter.title }))]} />}
      <Field label="Office notes" value={values.notes} onChangeText={set('notes')} multiline />
      <Button title={busy ? 'Saving…' : 'Save record'} onPress={update} disabled={busy || !values.title.trim()} />
      <Button title="Cancel" secondary onPress={onCancel} disabled={busy} />
    </View>
  );
}

function OfficeTeam({ office, refresh, setError, busy, setBusy }) {
  const [email, setEmail] = useState('');
  const perform = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await refresh();
      setEmail('');
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View>
      <Text style={styles.cardTitle}>Office team</Text>
      <Text style={styles.helper}>Team members can manage office records. Matter files and accounting require separate permissions.</Text>
      {office.team.map((person) => (
        <View key={person.id} style={styles.teamRow}>
          <View style={styles.teamCopy}>
            <Text style={styles.body}>{person.name}{person.id === office.owner_id ? ' · Owner' : ''}</Text>
            <Text style={styles.meta}>{person.email}</Text>
          </View>
          {office.owner && person.managed_by_practice && <Text style={styles.meta}>Managed in Practice Team</Text>}
          {office.owner && person.id !== office.owner_id && !person.managed_by_practice && <Button title="Remove access" danger disabled={busy} onPress={() => Alert.alert('Remove office access?', person.email, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove', style: 'destructive', onPress: () => perform(() => api.delete(`/api/offices/${office.id}/members/${person.id}`)) },
          ])} />}
        </View>
      ))}
      {office.owner && <>
        <Field label="Registered user's email" value={email} onChangeText={setEmail} keyboardType="email-address" />
        <Text style={styles.helper}>Access is granted immediately. Removing a member returns assigned work to the unassigned queue.</Text>
        <Button title="Grant office access" disabled={busy || !email.trim()} onPress={() => perform(() => api.post(`/api/offices/${office.id}/members`, { email }))} />
      </>}
    </View>
  );
}

export default function VirtualOfficeHub({ onOpenMatter }) {
  const [directory, setDirectory] = useState(null);
  const [officeId, setOfficeId] = useState('');
  const [office, setOffice] = useState(null);
  const [queue, setQueue] = useState(null);
  const [section, setSection] = useState('queue');
  const [kindFilter, setKindFilter] = useState('all');
  const [status, setStatus] = useState('open');
  const [assignment, setAssignment] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState(null);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const loadGeneration = useRef(0);

  const loadDirectory = useCallback(async () => {
    const response = await api.get('/api/offices');
    setDirectory(response.data);
    setOfficeId((current) => current || String(response.data.offices[0]?.id || ''));
    return response.data;
  }, []);

  const loadOffice = useCallback(async () => {
    const generation = ++loadGeneration.current;
    if (!officeId) {
      setOffice(null);
      setQueue(null);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [officeResponse, queueResponse] = await Promise.all([
        api.get(`/api/offices/${officeId}`),
        api.get(`/api/offices/${officeId}/items`, {
          params: {
            kind: section === 'appointments' ? 'appointment' : section === 'queue' && kindFilter !== 'all' ? kindFilter : '',
            status,
            mine: assignment === 'mine',
            unassigned: assignment === 'unassigned',
            search,
            page,
          },
        }),
      ]);
      if (generation === loadGeneration.current) {
        setOffice(officeResponse.data);
        setQueue(queueResponse.data);
      }
    } catch (failure) {
      if (generation === loadGeneration.current) {
        setOffice(null);
        setQueue(null);
        setEditor(null);
        setHistory(null);
        setError(messageFor(failure));
      }
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  }, [assignment, section, kindFilter, officeId, page, search, status]);

  useEffect(() => {
    loadDirectory().catch((failure) => setError(messageFor(failure)));
  }, [loadDirectory]);

  useEffect(() => {
    loadOffice();
    return () => { loadGeneration.current += 1; };
  }, [loadOffice]);

  const refresh = async () => {
    await loadDirectory();
    await loadOffice();
  };

  const createOffice = async () => {
    setBusy(true);
    setError('');
    try {
      const response = await api.post('/api/offices');
      setDirectory((current) => ({
        ...current,
        offices: [...(current?.offices || []).filter((entry) => entry.id !== response.data.id), response.data],
      }));
      setOfficeId(String(response.data.id));
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setBusy(false);
    }
  };

  const changeSection = (value) => {
    setSection(value);
    setStatus('open');
    setPage(1);
    setEditor(null);
    setHistory(null);
  };
  const changeKindFilter = (value) => {
    setKindFilter(value);
    setStatus('open');
    setPage(1);
    setEditor(null);
    setHistory(null);
  };

  const saveItem = async (values) => {
    setBusy(true);
    setError('');
    try {
      const url = `/api/offices/${office.id}/items`;
      if (editor.item) await api.patch(`${url}/${editor.item.id}`, { item: values });
      else await api.post(url, { item: values });
      setEditor(null);
      await loadOffice();
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setBusy(false);
    }
  };

  const openHistory = async (item) => {
    setBusy(true);
    setError('');
    try {
      const response = await api.get(`/api/offices/${office.id}/items/${item.id}/history`);
      setHistory({ title: item.title, events: response.data });
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setBusy(false);
    }
  };

  const recordKind = section === 'appointments' ? 'appointment' : kindFilter;
  const statusOptions = [
    { value: 'open', label: 'Open records' },
    { value: '', label: 'All statuses' },
    ...[...new Set(recordKind === 'all' ? Object.values(STATUSES).flat() : STATUSES[recordKind])].map((value) => ({ value, label: value.replaceAll('_', ' ') })),
  ];

  return (
    <View style={styles.screen}>
      <Text style={styles.heading}>Virtual office</Text>
      <Text style={styles.helper}>Manage your reception desk, appointments, follow-ups and call-centre work in one shared space.</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!directory && !error && <ActivityIndicator color="#f59e0b" />}
      {!!directory && <>
        {!!directory.offices.length && <Select
          label="Office"
          value={officeId}
          onChange={(value) => {
            setOfficeId(value);
            setOffice(null);
            setQueue(null);
            setPage(1);
            setEditor(null);
            setHistory(null);
          }}
          options={directory.offices.map((entry) => ({ value: entry.id, label: entry.name }))}
        />}
        {directory.can_create && !directory.offices.some((entry) => entry.owner) && <Button title="Open my office" disabled={busy} onPress={createOffice} />}
        {!!officeId && <Button title="Refresh office" secondary disabled={loading} onPress={refresh} />}
        {!directory.offices.length && <Text style={styles.empty}>{directory.can_create ? 'Open your office to organise practice operations.' : 'No office access yet. Ask the practitioner to add your registered email to the office team.'}</Text>}
      </>}
      {!!office && <>
        <View style={styles.stats}>
          {Object.entries(KINDS).map(([key, title]) => (
            <TouchableOpacity key={key} style={styles.stat} onPress={() => { changeSection('queue'); changeKindFilter(key); }}>
              <Text style={styles.statNumber}>{office.counts?.[key] || 0}</Text>
              <Text style={styles.statLabel}>Open {title.toLowerCase()}</Text>
            </TouchableOpacity>
          ))}
          <View style={[styles.stat, styles.overdue]}><Text style={styles.statNumber}>{office.overdue || 0}</Text><Text style={styles.statLabel}>Overdue follow-ups</Text></View>
        </View>
        <View style={styles.kindNav}>
          {[['queue', 'Work queue'], ['appointments', 'Appointments'], ['team', 'Team']].map(([value, label]) => (
            <TouchableOpacity key={value} onPress={() => changeSection(value)} style={[styles.kindButton, section === value && styles.activeKind]}>
              <Text style={[styles.kindText, section === value && styles.activeKindText]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {section === 'team' ? (
          <OfficeTeam office={office} refresh={loadOffice} setError={setError} busy={busy} setBusy={setBusy} />
        ) : <>
          {recordKind === 'call' && <Text style={styles.callNote}>Log calls, assign agents and track callbacks. Calls are made using your telephone service; this desk does not dial or record calls.</Text>}
          {section === 'queue' && <Select label="Record type" value={kindFilter} onChange={changeKindFilter} options={[
            { value: 'all', label: 'All record types' },
            ...Object.entries(KINDS).map(([value, label]) => ({ value, label })),
          ]} />}
          <Field label="Search subject, contact or phone" value={search} onChangeText={(value) => { setSearch(value); setPage(1); }} />
          <Select label="Filter status" value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={statusOptions} />
          <Select label="Assignment" value={assignment} onChange={setAssignment} options={[
            { value: 'all', label: 'Everyone' },
            { value: 'mine', label: 'Assigned to me' },
            { value: 'unassigned', label: 'Unassigned' },
          ]} />
          <Button title="New record" disabled={loading} onPress={() => { setEditor({ item: null }); setHistory(null); }} />
          {editor && <OfficeItemForm office={office} kind={recordKind} allowKindChange={section === 'queue' && recordKind === 'all'} item={editor.item} onSave={saveItem} onCancel={() => setEditor(null)} busy={busy} />}
          {loading && <ActivityIndicator color="#f59e0b" />}
          {queue && !queue.items.length && <Text style={styles.empty}>No records match this view.</Text>}
          {queue?.items.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.status}>{item.status?.replaceAll('_', ' ')}</Text>
              </View>
              <Text style={styles.meta}>{KINDS[item.kind]}</Text>
              <Text style={styles.meta}>{item.priority} priority · {office.team.find((person) => person.id === item.assignee_id)?.name || 'Unassigned'}</Text>
              <Text style={styles.meta}>{[item.contact_name, item.phone, item.email].filter(Boolean).join(' · ') || 'No contact details'}</Text>
              {item.kind === 'call' && <Text style={styles.meta}>{item.direction} call · {item.outcome?.replaceAll('_', ' ') || 'Outcome not recorded'}{item.duration_seconds != null ? ` · ${item.duration_seconds} seconds` : ''}</Text>}
              {!!item.starts_at && <Text style={styles.meta}>Appointment: {displayTime(item.starts_at)} – {displayTime(item.ends_at)} SAST</Text>}
              {!!item.due_at && <Text style={styles.meta}>{item.kind === 'call' ? 'Callback' : 'Follow-up'}: {displayTime(item.due_at)} SAST</Text>}
              {!!item.notes && <Text style={styles.body}>{item.notes}</Text>}
              <View style={styles.actions}>
                <Button title="Edit" secondary disabled={loading} onPress={() => { setEditor({ item }); setHistory(null); }} />
                <Button title="History" secondary disabled={busy} onPress={() => openHistory(item)} />
                {office.owner && item.case_id && onOpenMatter && <Button title="Open matter" secondary onPress={() => onOpenMatter(item.case_id)} />}
              </View>
            </View>
          ))}
          {!!queue && <View style={styles.pager}>
            <Text style={styles.meta}>{queue.total} records · Page {page} of {Math.max(1, Math.ceil(queue.total / 50))}</Text>
            <View style={styles.actions}>
              <Button title="Previous" secondary disabled={page === 1 || loading} onPress={() => setPage((value) => value - 1)} />
              <Button title="Next" secondary disabled={page * 50 >= queue.total || loading} onPress={() => setPage((value) => value + 1)} />
            </View>
          </View>}
        </>}
        {history && <View style={styles.card}>
          <Text style={styles.cardTitle}>History: {history.title}</Text>
          <Text style={styles.helper}>Most recent 100 events</Text>
          {history.events.map((event) => (
            <View key={event.id} style={styles.historyRow}>
              <Text style={styles.meta}>{displayTime(event.created_at)} · {event.actor_name} · {event.action.replaceAll('_', ' ')}</Text>
              {Object.entries(event.changeset || {}).map(([field, values]) => (
                <Text key={field} style={styles.meta}>{field.replaceAll('_', ' ')}: {String(values[0] ?? 'Empty')} → {String(values[1] ?? 'Empty')}</Text>
              ))}
            </View>
          ))}
          <Button title="Close history" secondary onPress={() => setHistory(null)} />
        </View>}
        {office.owner && <View style={styles.card}>
          <Text style={styles.cardTitle}>From your matters</Text>
          <Text style={styles.helper}>Upcoming shared dates and pending matter tasks.</Text>
          {[...(office.matter_dates || []), ...(office.matter_tasks || [])].map((item) => (
            <View key={`${item.case_id}-${item.id}-${item.starts_at || item.due_date}`} style={styles.linkRow}>
              {onOpenMatter
                ? <TouchableOpacity onPress={() => onOpenMatter(item.case_id)}><Text style={styles.link}>{item.title}</Text></TouchableOpacity>
                : <Text style={styles.body}>{item.title}</Text>}
              <Text style={styles.meta}>{item.starts_at ? displayTime(item.starts_at) : item.due_date || 'No due date'}</Text>
            </View>
          ))}
          {!office.matter_dates?.length && !office.matter_tasks?.length && <Text style={styles.meta}>No upcoming matter dates or pending tasks.</Text>}
        </View>}
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  heading: { color: '#111827', fontSize: 24, fontWeight: '900', marginBottom: 8 },
  helper: { color: '#6b7280', fontSize: 14, lineHeight: 20, marginVertical: 8 },
  error: { color: '#b91c1c', backgroundColor: '#fee2e2', padding: 10, borderRadius: 8, marginBottom: 10 },
  field: { marginVertical: 6 },
  label: { color: '#374151', fontSize: 13, fontWeight: '700', marginBottom: 5 },
  input: { backgroundColor: 'white', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: '#111827', fontSize: 15 },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  picker: { backgroundColor: 'white', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, overflow: 'hidden' },
  button: { backgroundColor: '#f59e0b', borderRadius: 9, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', marginVertical: 4, minWidth: 92 },
  secondaryButton: { backgroundColor: '#e5e7eb' },
  dangerButton: { backgroundColor: '#dc2626' },
  disabled: { opacity: 0.5 },
  buttonText: { color: 'white', fontWeight: '800', fontSize: 12 },
  secondaryButtonText: { color: '#1f2937' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  stat: { width: '48%', backgroundColor: 'white', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, padding: 12 },
  overdue: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  statNumber: { color: '#111827', fontSize: 22, fontWeight: '900' },
  statLabel: { color: '#4b5563', fontSize: 12, marginTop: 4 },
  kindNav: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 },
  kindButton: { borderWidth: 1, borderColor: '#d1d5db', backgroundColor: 'white', borderRadius: 18, paddingHorizontal: 10, paddingVertical: 8 },
  activeKind: { backgroundColor: '#111827', borderColor: '#111827' },
  kindText: { color: '#374151', fontSize: 12, fontWeight: '700' },
  activeKindText: { color: '#fbbf24' },
  callNote: { backgroundColor: '#eff6ff', color: '#1e3a8a', borderRadius: 9, padding: 12, lineHeight: 19, marginVertical: 8 },
  card: { backgroundColor: 'white', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#e5e7eb', marginVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  cardTitle: { color: '#111827', fontSize: 16, fontWeight: '800', flexShrink: 1 },
  status: { color: '#92400e', backgroundColor: '#fef3c7', borderRadius: 16, paddingHorizontal: 8, paddingVertical: 4, fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },
  meta: { color: '#6b7280', fontSize: 13, lineHeight: 19, marginTop: 5 },
  body: { color: '#374151', fontSize: 15, lineHeight: 21, marginTop: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  pager: { alignItems: 'center', marginVertical: 12 },
  empty: { color: '#6b7280', textAlign: 'center', paddingVertical: 22 },
  teamRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: 1, borderColor: '#e5e7eb', paddingVertical: 10 },
  teamCopy: { flex: 1 },
  historyRow: { borderTopWidth: 1, borderColor: '#e5e7eb', paddingVertical: 8 },
  linkRow: { paddingVertical: 8, borderBottomWidth: 1, borderColor: '#e5e7eb' },
  link: { color: '#1d4ed8', textDecorationLine: 'underline', fontWeight: '700' },
  form: { backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fcd34d', borderRadius: 12, padding: 12, marginVertical: 8 },
});
