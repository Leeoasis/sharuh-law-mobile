import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import api from '../../api/axiosInstance';

const SECTIONS = [
  'Overview', 'Matters', 'Billing', 'Time', 'Transactions',
  'Contacts', 'Trust', 'Ledgers', 'Bank reconciliation', 'Bank accounts',
  'Approvals', 'Reports', 'Trust review', 'Audit & recovery', 'Team', 'Settings',
  'Migration import', 'Interest & LPFF',
];
const today = () => new Date().toISOString().slice(0, 10);
const requestKey = () => `mobile-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
const money = (cents) => `ZAR ${((Number(cents) || 0) / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cents = (value) => {
  const amount = Number(String(value || '').replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter an amount greater than zero.');
  return Math.round(amount * 100);
};
const text = (value) => value === null || value === undefined || value === '' ? '—' : String(value);
const titleCase = (value) => String(value || '').replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const apiError = (error) => error?.response?.data?.error || error?.response?.data?.message || error?.message || 'The request could not be completed.';
const previousMonthEnd = () => {
  const date = new Date();
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 0)).toISOString().slice(0, 10);
};

async function shareExport(path, filename) {
  if (Platform.OS === 'web') {
    const response = await api.get(path, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error('File sharing is unavailable on this device.');
  const token = await AsyncStorage.getItem('token');
  if (!token) throw new Error('Sign in again to download accounting records.');
  const destination = `${FileSystem.cacheDirectory}${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  try {
    const response = await FileSystem.downloadAsync(
      `${api.defaults.baseURL.replace(/\/$/, '')}${path}`,
      destination,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (response.status !== 200) throw new Error('The accounting export could not be downloaded.');
    await Sharing.shareAsync(response.uri);
  } finally {
    await FileSystem.deleteAsync(destination, { idempotent: true });
  }
}

function confirmAction(title, message) {
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Confirm', style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

function SectionTitle({ title, detail }) {
  return <View style={styles.sectionTitle}><Text style={styles.h2}>{title}</Text>{detail ? <Text style={styles.muted}>{detail}</Text> : null}</View>;
}

function Card({ title, children, tone }) {
  return <View style={[styles.card, tone === 'warning' && styles.warningCard, tone === 'success' && styles.successCard]}>
    {title ? <Text style={styles.cardTitle}>{title}</Text> : null}{children}
  </View>;
}

function DataRow({ label, value, strong }) {
  return <View style={styles.dataRow}><Text style={styles.rowLabel}>{label}</Text><Text style={[styles.rowValue, strong && styles.strong]}>{text(value)}</Text></View>;
}

function ActionButton({ label, onPress, disabled, secondary, danger }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, secondary && styles.secondaryButton, danger && styles.dangerButton,
      (disabled || pressed) && styles.buttonMuted]}>
    <Text style={[styles.buttonText, secondary && styles.secondaryButtonText, danger && styles.dangerButtonText]}>{label}</Text>
  </Pressable>;
}

function FormCard({ title, fields, initial = {}, submit, label = 'Save', disabled, note }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((field) => [field.name, String(initial[field.name] ?? field.defaultValue ?? '')])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (name, value) => setValues((current) => ({ ...current, [name]: value }));
  const save = async () => {
    if (saving || disabled) return;
    setError('');
    for (const field of fields) {
      if (field.required && !String(values[field.name] || '').trim()) {
        setError(`${field.label} is required.`);
        return;
      }
      if (field.type === 'date' && values[field.name] && !/^\d{4}-\d{2}-\d{2}$/.test(values[field.name])) {
        setError(`${field.label} must use YYYY-MM-DD.`);
        return;
      }
      if (field.type === 'amount' && values[field.name]) {
        const amount = Number(values[field.name]);
        if (!Number.isFinite(amount) || (field.positive !== false && amount <= 0) || amount < 0) {
          setError(`${field.label} must be a valid${field.positive === false ? '' : ' positive'} amount.`);
          return;
        }
      }
      if (field.type === 'number' && values[field.name] && !Number.isFinite(Number(values[field.name]))) {
        setError(`${field.label} must be a number.`);
        return;
      }
    }
    setSaving(true);
    try {
      await submit(values);
      setError('');
    } catch (failure) {
      setError(apiError(failure));
    } finally {
      setSaving(false);
    }
  };
  return <Card title={title}>
    {note ? <Text style={styles.note}>{note}</Text> : null}
    {fields.map((field) => <View key={field.name} style={styles.field}>
      <Text style={styles.label}>{field.label}{field.required ? ' *' : ''}</Text>
      {field.options ? <View style={styles.pickerWrap}><Picker selectedValue={values[field.name]} enabled={!disabled && !saving} onValueChange={(value) => set(field.name, String(value ?? ''))} style={styles.picker}>
        {field.options.map((option) => typeof option === 'string'
          ? <Picker.Item key={option} label={titleCase(option)} value={option} />
          : <Picker.Item key={String(option.value)} label={option.label} value={String(option.value ?? '')} />)}
      </Picker></View> : <TextInput
        accessibilityLabel={field.label}
        value={values[field.name]}
        onChangeText={(value) => set(field.name, value)}
        editable={!disabled && !saving}
        placeholder={field.placeholder || ''}
        placeholderTextColor="#94a3b8"
        multiline={field.type === 'textarea'}
        keyboardType={field.type === 'amount' || field.type === 'number' ? 'decimal-pad' : field.type === 'email' ? 'email-address' : 'default'}
        autoCapitalize={field.type === 'email' ? 'none' : 'sentences'}
        style={[styles.input, field.type === 'textarea' && styles.textarea]}
      />}
    </View>)}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <ActionButton label={saving ? 'Saving…' : label} disabled={disabled || saving} onPress={save} />
  </Card>;
}

function ContactOptions({ data, kind }) {
  return [{ value: '', label: 'Choose contact' }, ...(data?.contacts || []).filter((contact) => !kind || contact.kind === kind).map((contact) => ({ value: contact.id, label: contact.name }))];
}

function MatterOptions({ data, contactId }) {
  const outside = (data?.accounting_matters || []).filter((matter) => !contactId || String(matter.contact_id) === String(contactId));
  const cases = (data?.matters || []).filter((matter) => !contactId || String(matter.contact_id) === String(contactId));
  return [{ value: '', label: 'No matter' },
    ...cases.map((matter) => ({ value: `platform:${matter.id}`, label: `${matter.title} · Case ${matter.id}` })),
    ...outside.map((matter) => ({ value: `outside:${matter.id}`, label: `${matter.title} · Matter ${matter.id}` }))];
}

function matterPayload(value) {
  if (!value) return {};
  const [source, id] = value.split(':');
  return source === 'platform' ? { case_id: id } : { accounting_matter_id: id };
}

function bankOptions(data, kind) {
  return [{ value: '', label: 'Default ledger account' }, ...(data?.bank_accounts || []).filter((bank) => bank.active && (!kind || (kind === 'business' ? bank.kind === 'business' : bank.kind !== 'business')))
    .map((bank) => ({ value: bank.id, label: `${bank.name}${bank.last_four ? ` · ••••${bank.last_four}` : ''}` }))];
}

function ReadOnlyNotice() {
  return <Card tone="warning" title="Read-only accounting access"><Text style={styles.body}>Your accounting role allows you to inspect records, but not create, change, post, or approve them.</Text></Card>;
}

export default function AccountingHub() {
  const [data, setData] = useState(null);
  const [section, setSection] = useState('Overview');
  const [billingKind, setBillingKind] = useState('invoice');
  const [busy, setBusy] = useState(false);
  const [busyMessage, setBusyMessage] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [bookId, setBookId] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(null);
  const [selectedInstructionId, setSelectedInstructionId] = useState(null);
  const [statement, setStatement] = useState(null);
  const [ledgerType, setLedgerType] = useState('business');
  const [ledger, setLedger] = useState(null);
  const [selectedTimeIds, setSelectedTimeIds] = useState([]);
  const [reportFrom, setReportFrom] = useState(`${today().slice(0, 4)}-01-01`);
  const [reportTo, setReportTo] = useState(today());
  const [reportData, setReportData] = useState(null);
  const [trustThrough, setTrustThrough] = useState(previousMonthEnd());
  const [trustLoadedThrough, setTrustLoadedThrough] = useState('');
  const [trustReview, setTrustReview] = useState(null);
  const [interestFrom, setInterestFrom] = useState(`${today().slice(0, 4)}-01-01`);
  const [interestTo, setInterestTo] = useState(today());
  const [interestReport, setInterestReport] = useState(null);
  const [auditFrom, setAuditFrom] = useState(`${today().slice(0, 4)}-01-01`);
  const [auditTo, setAuditTo] = useState(today());
  const [migrationJson, setMigrationJson] = useState(JSON.stringify({
    format_version: '1',
    source_name: 'External accounting platform',
    external_reference: 'migration-reference',
    accounts: [{ external_key: 'consulting-income', code: '4011', name: 'Consulting income', category: 'income', active: true }],
    bank_accounts: [],
    contacts: [{ external_key: 'client-a', kind: 'client', name: 'Example client', email: '', address: 'Example address' }],
    matters: [{ external_key: 'matter-a', contact_external_key: 'client-a', title: 'Example matter', reference: 'MAT-001', status: 'open' }],
    opening_balances: [],
    journal_entries: [],
    invoices: [],
    time_entries: [],
  }, null, 2));
  const [migrationPreview, setMigrationPreview] = useState(null);

  const refresh = useCallback(async (selectedBook = bookId) => {
    setError('');
    const response = await api.get('/api/accounting', selectedBook ? { params: { book_id: selectedBook } } : undefined);
    setData(response.data);
    setBookId(String(response.data?.book?.id || selectedBook || ''));
    return response.data;
  }, [bookId]);

  useEffect(() => {
    let active = true;
    api.get('/api/accounting').then((response) => {
      if (active) {
        setData(response.data);
        setBookId(String(response.data?.book?.id || ''));
      }
    }).catch((failure) => { if (active) setError(apiError(failure)); });
    return () => { active = false; };
  }, []);

  const act = useCallback(async (operation, message = null) => {
    if (busy) return;
    setBusy(true);
    setBusyMessage(message);
    setError('');
    try {
      await operation();
      await refresh();
    } catch (failure) {
      setError(apiError(failure));
    } finally {
      setBusy(false);
      setBusyMessage(null);
    }
  }, [busy, refresh]);

  const send = async (method, path, body, selectedBook = bookId) => {
    const config = selectedBook ? { params: { book_id: selectedBook } } : undefined;
    return api[method](path, body, config);
  };

  const access = data?.permissions || {};
  const canWrite = access.can_write === true;
  const canReview = access.can_review === true;
  const owner = access.owner === true;
  const invoices = data?.invoices || [];
  const selectedInvoice = invoices.find((item) => String(item.id) === String(selectedInvoiceId));
  const selectedInvoiceContact = (data?.contacts || []).find((contact) => String(contact.id) === String(selectedInvoice?.contact_id));
  const instructions = data?.payment_instructions || [];
  const selectedInstruction = instructions.find((item) => String(item.id) === String(selectedInstructionId));
  const pendingCount = instructions.filter((item) => item.status === 'pending').length;
  const filteredContacts = useMemo(() => (data?.contacts || []).filter((contact) =>
    [contact.name, contact.email, contact.phone, contact.kind].some((value) => String(value || '').toLowerCase().includes(query.toLowerCase()))), [data, query]);

  const requireConfirm = async (title, message, callback, busyMessage) => {
    if (!(await confirmAction(title, message))) return;
    await act(callback, busyMessage);
  };

  const switchBook = async (id) => {
    if (busy || String(data?.book?.id) === String(id)) return;
    const selectedBook = data?.books?.find((book) => String(book.id) === String(id));
    setBusyMessage(selectedBook ? `Opening ${selectedBook.name}…` : 'Opening practice book…');
    setBusy(true); setError(''); setSection('Overview'); setSelectedInvoiceId(null);
    try {
      const selected = await refresh(id);
      setBookId(String(selected.book.id));
    } catch (failure) {
      setError(apiError(failure));
    } finally {
      setBusy(false);
      setBusyMessage(null);
    }
  };

  const loadLedger = async (type = ledgerType) => {
    setBusy(true); setError('');
    try {
      const response = await api.get('/api/accounting/ledger', { params: { ledger_type: type, from: `${today().slice(0, 4)}-01-01`, to: today(), book_id: bookId } });
      setLedger(response.data);
      setLedgerType(type);
    } catch (failure) {
      setError(apiError(failure));
      setLedger(null);
    } finally {
      setBusy(false);
    }
  };

  const loadTrustReview = async () => {
    const response = await api.get('/api/accounting/trust-review', { params: { through: trustThrough, book_id: bookId } });
    setTrustReview(response.data);
    setTrustLoadedThrough(trustThrough);
  };

  const loadInterestReport = async () => {
    const response = await api.get('/api/accounting/interest', { params: { from: interestFrom, to: interestTo, book_id: bookId } });
    setInterestReport(response.data);
  };

  const loadReports = async () => {
    const response = await api.get('/api/accounting/reports', { params: { from: reportFrom, to: reportTo, book_id: bookId } });
    setReportData(response.data);
  };

  if (!data) return <View style={styles.loading}>{error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : <><ActivityIndicator color="#0f2c52" /><Text style={styles.muted}>Loading your practice books…</Text></>}</View>;

  const writeNotice = !canWrite ? <ReadOnlyNotice /> : null;
  const currentSection = (name) => {
    if (!owner && (name === 'Team' || name === 'Settings')) return;
    setSection(name);
  };

  const overview = () => {
    const reports = data.reports || {};
    const trial = reports.trial_balance || [];
    const bank = trial.find((item) => item.account === '1000');
    const ageing = reports.ageing || [];
    const outstanding = ageing.filter((item) => item.kind === 'invoice').reduce((sum, item) => sum + (Number(item.outstanding_cents) || 0), 0);
    const assistant = data.assistant || {};
    return <>
      <SectionTitle title="Practice overview" detail="A live snapshot from your accounting book." />
      <View style={styles.metrics}>
        <Card title="Client invoices outstanding"><Text style={styles.metric}>{money(outstanding)}</Text></Card>
        <Card title="Business bank ledger"><Text style={styles.metric}>{money(bank?.balance_cents)}</Text></Card>
        <Card title="Profit this year"><Text style={styles.metric}>{money(reports.income_statement?.profit_cents)}</Text></Card>
        <Card title="Client trust funds"><Text style={styles.metric}>{money(reports.trust_liability_cents)}</Text></Card>
      </View>
      <Card title={data.book.name}>
        <DataRow label="Currency" value="ZAR" />
        <DataRow label="VAT status" value={data.book.vat_registered ? `Registered · ${data.book.vat_number || 'number not recorded'}` : 'Not registered'} />
        <DataRow label="Closed through" value={data.book.closed_through || 'No periods closed'} />
        <DataRow label="Role" value={titleCase(access.role || 'accountant')} />
      </Card>
      {pendingCount > 0 && <Card tone="warning" title={`${pendingCount} outgoing record${pendingCount === 1 ? '' : 's'} awaiting review`}><Text style={styles.body}>Pending instructions have no ledger effect. Open Approvals to review.</Text><ActionButton label="Open approvals" onPress={() => setSection('Approvals')} /></Card>}
      <SectionTitle title="Work queue" />
      <View style={styles.queue}>
        {[
          [`${assistant.overdue_invoices || 0} overdue invoices`, 'Billing'],
          [`${assistant.unpaid_bills || 0} unpaid supplier bills`, 'Billing'],
          [`${assistant.unbilled_minutes || 0} unbilled minutes`, 'Time'],
          [`${assistant.unmatched_bank_lines || 0} unmatched bank lines`, 'Bank reconciliation'],
          [`${assistant.closed_matters_with_balances || 0} closed matters with balances`, 'Matters'],
        ].map(([label, target]) => <Pressable key={target} onPress={() => setSection(target)} style={styles.queueItem}><Text style={styles.body}>{label}</Text><Text style={styles.link}>View →</Text></Pressable>)}
      </View>
      <Card tone="success" title="Keep client trust separate"><Text style={styles.body}>Trust funds remain client money. Record deposits against the client and matter; fees are transferred only after they are earned and properly due.</Text></Card>
    </>;
  };

  const mattersView = () => {
    const outside = data.accounting_matters || [];
    const cases = data.matters || [];
    return <>
      <SectionTitle title="Matters" detail="Platform cases and outside matters linked to accounting activity." />
      {[...cases.map((item) => ({ ...item, source: 'Platform case', client: item.client_name, trust: item.trust_cents, key: `platform:${item.id}` })),
        ...outside.map((item) => ({ ...item, source: 'Outside matter', client: item.contact_name, key: `outside:${item.id}` }))].map((matter) =>
        <Card key={matter.key} title={matter.title}>
          <DataRow label="Source / status" value={`${matter.source} · ${titleCase(matter.status || 'open')}`} />
          <DataRow label="Client" value={matter.client} />
          <DataRow label="Reference" value={matter.reference || (matter.source === 'Platform case' ? `CASE-${matter.id}` : '—')} />
          <DataRow label="Trust balance" value={money(matter.trust_balance_cents ?? matter.trust)} />
          <DataRow label="Unbilled time" value={`${matter.unbilled_minutes || 0} minutes`} />
          {matter.source === 'Platform case' && !matter.contact_id && canWrite && <ActionButton label="Create billing contact" secondary onPress={() => requireConfirm('Create billing contact?', 'This uses the platform case client details to create a billing contact.', () => send('post', `/api/accounting/cases/${matter.id}/billing-contact`, {}))} />}
          <Text style={styles.muted}>{matter.description || 'No matter description.'}</Text>
        </Card>)}
      {writeNotice}
      {canWrite && <FormCard title="Create outside matter" disabled={busy} initial={{ status: 'open' }} fields={[
        { name: 'title', label: 'Matter title', required: true },
        { name: 'contact_id', label: 'Client', options: ContactOptions({ contacts: data.contacts }, 'client'), required: true },
        { name: 'reference', label: 'Matter reference' }, { name: 'status', label: 'Status', options: ['open', 'closed'] },
        { name: 'file_type', label: 'Matter type' }, { name: 'description', label: 'Description', type: 'textarea' },
      ]} submit={async (values) => { await send('post', '/api/accounting/matters', { matter: values }); await refresh(); }} />}
    </>;
  };

  const invoiceView = (kind) => {
    const docs = invoices.filter((item) => item.kind === kind);
    const contacts = ContactOptions({ contacts: data.contacts }, kind === 'bill' ? 'supplier' : 'client');
    const draftLines = selectedInvoice?.kind === kind && selectedInvoice.status === 'draft' ? selectedInvoice.lines || [] : [];
    const draftMatter = selectedInvoice?.case_id ? `platform:${selectedInvoice.case_id}`
      : selectedInvoice?.accounting_matter_id ? `outside:${selectedInvoice.accounting_matter_id}` : '';
    const editFields = [
      { name: 'contact_id', label: kind === 'bill' ? 'Supplier' : 'Client', options: contacts, required: true },
      { name: 'matter', label: 'Linked matter', options: MatterOptions(data) },
      { name: 'issued_on', label: 'Document date', type: 'date', required: true },
      { name: 'due_on', label: 'Due date', type: 'date', required: true },
      ...(kind === 'bill' ? [{ name: 'supplier_reference', label: 'Supplier invoice reference', required: true }] : []),
      { name: 'notes', label: 'Notes', type: 'textarea' },
      ...draftLines.flatMap((line, index) => [
        { name: `line_${index}_description`, label: `Line ${index + 1} description`, required: true },
        { name: `line_${index}_quantity`, label: `Line ${index + 1} quantity`, type: 'number', required: true },
        { name: `line_${index}_amount`, label: `Line ${index + 1} unit price excluding VAT (ZAR)`, type: 'amount', required: true },
        { name: `line_${index}_tax`, label: `Line ${index + 1} VAT rate in basis points`, type: 'number', required: true },
      ]),
    ];
    const editInitial = selectedInvoice ? {
      contact_id: String(selectedInvoice.contact_id || ''),
      matter: draftMatter,
      issued_on: selectedInvoice.issued_on || today(),
      due_on: selectedInvoice.due_on || today(),
      supplier_reference: selectedInvoice.supplier_reference || '',
      notes: selectedInvoice.notes || '',
      ...draftLines.reduce((values, line, index) => ({
        ...values,
        [`line_${index}_description`]: line.description || '',
        [`line_${index}_quantity`]: String(line.quantity || '1'),
        [`line_${index}_amount`]: (Number(line.unit_cents) / 100).toFixed(2),
        [`line_${index}_tax`]: String(line.tax_bps || 0),
      }), {}),
    } : {};
    const invoicePath = (operation) => `/api/accounting/invoices/${selectedInvoice.id}/${operation}`;
    return <>
      <SectionTitle title={kind === 'bill' ? 'Supplier bills' : 'Invoices'} detail="Drafting is not posting. Issuing a document creates its accounting entry." />
      {docs.map((invoice) => <Pressable key={invoice.id} onPress={() => setSelectedInvoiceId(invoice.id)} style={[styles.listItem, String(invoice.id) === String(selectedInvoiceId) && styles.selectedItem]}>
        <View style={styles.flexOne}><Text style={styles.itemTitle}>{invoice.number || `Draft ${invoice.id}`}</Text><Text style={styles.muted}>{invoice.contact_name} · {titleCase(invoice.status)}</Text></View>
        <Text style={styles.itemAmount}>{money(invoice.outstanding_cents)}</Text>
      </Pressable>)}
      {selectedInvoice?.kind === kind && <Card title={`${selectedInvoice.number || `Draft ${selectedInvoice.id}`} · ${selectedInvoice.contact_name}`}>
        <DataRow label="Status / due" value={`${titleCase(selectedInvoice.status)} · ${selectedInvoice.due_on || 'no due date'}`} />
        <DataRow label="Total" value={money(selectedInvoice.total_cents)} strong />
        <DataRow label="Outstanding" value={money(selectedInvoice.outstanding_cents)} strong />
        {(selectedInvoice.lines || []).map((line, index) => <DataRow key={`${line.id || index}`} label={`${line.description} × ${line.quantity}`} value={money(line.total_cents)} />)}
        {selectedInvoice.status === 'draft' && canWrite && <FormCard key={`edit-${selectedInvoice.id}-${selectedInvoice.updated_at}`} title="Edit draft document" disabled={busy} initial={editInitial} fields={editFields} label="Save draft changes" submit={async (values) => {
          const lines = draftLines.map((line, index) => {
            const tax_bps = Number(values[`line_${index}_tax`]);
            if (!Number.isInteger(tax_bps) || tax_bps < 0 || tax_bps > 10000) throw new Error(`Line ${index + 1} VAT rate must be between 0 and 10000 basis points.`);
            return { description: values[`line_${index}_description`].trim(), quantity: values[`line_${index}_quantity`], unit_cents: cents(values[`line_${index}_amount`]), tax_bps };
          });
          await send('patch', `/api/accounting/invoices/${selectedInvoice.id}`, { invoice: {
            contact_id: values.contact_id, ...matterPayload(values.matter), issued_on: values.issued_on, due_on: values.due_on,
            supplier_reference: values.supplier_reference, notes: values.notes, lines,
          } });
          await refresh();
        }} />}
        {canWrite && selectedInvoice.status === 'draft' && <ActionButton label="Issue and post this document" disabled={busy} onPress={() => requireConfirm('Issue document?', 'This creates a ledger entry. Confirm that the invoice/bill, client or supplier, and amounts are correct.', () => send('post', invoicePath('issue'), {}))} />}
        {canWrite && selectedInvoice.status === 'issued' && Number(selectedInvoice.outstanding_cents) > 0 && <FormCard title={kind === 'bill' ? 'Record actual supplier payment' : 'Record actual client payment'} disabled={busy} initial={{ amount: (selectedInvoice.outstanding_cents / 100).toFixed(2), date: today(), reference: '', bank_account_id: '' }} fields={[
          { name: 'amount', label: 'Amount in ZAR', type: 'amount', required: true },
          { name: 'date', label: 'Payment date', type: 'date', required: true },
          { name: 'reference', label: 'Actual bank reference', required: true },
          { name: 'bank_account_id', label: kind === 'bill' ? 'Business bank account' : 'Account that received client payment', options: bankOptions(data, kind === 'bill' ? 'business' : undefined) },
        ]} label="Record payment" submit={async (values) => {
          const amount_cents = cents(values.amount);
          const account = data.bank_accounts.find((bank) => String(bank.id) === String(values.bank_account_id));
          const bank_account = kind === 'bill' || account?.kind === 'business' ? 'business' : 'trust';
          await requireConfirm('Record actual payment?', `This posts an actual ${kind === 'bill' ? 'supplier payment' : 'client payment'} of ${money(amount_cents)} to the ${bank_account} ledger using reference ${values.reference}. It does not move money at the bank.`, async () => {
            await send('post', invoicePath('settle'), { date: values.date, reference: values.reference.trim(), amount_cents, key: requestKey(), bank_account_id: values.bank_account_id || null, bank_account });
          });
        }} note={kind === 'invoice' ? 'Choose the business or trust account that actually received payment. Trust receipts remain client funds until fees are properly transferred.' : 'Record only an actual supplier payment from the business account.'} />}
        {canWrite && kind === 'invoice' && selectedInvoice.status === 'issued' && <View style={styles.actions}>
          <ActionButton label="Email invoice" secondary disabled={busy || !selectedInvoiceContact?.email} onPress={() => requireConfirm('Email this invoice?', `This sends the issued invoice to ${selectedInvoiceContact?.email || 'the client contact'}.`, () => send('post', invoicePath('email'), { key: requestKey() }))} />
          {Number(selectedInvoice.outstanding_cents) > 0 && <ActionButton label="Send payment reminder" secondary disabled={busy || !selectedInvoiceContact?.email} onPress={() => requireConfirm('Send payment reminder?', `This sends a reminder to ${selectedInvoiceContact?.email || 'the client contact'}.`, () => send('post', invoicePath('remind'), { key: requestKey() }))} />}
        </View>}
        {canWrite && kind === 'invoice' && selectedInvoice.status === 'issued' && <FormCard title="Issue a credit note" disabled={busy} initial={{ date: today() }} fields={[
          { name: 'date', label: 'Credit note date', type: 'date', required: true },
          { name: 'reason', label: 'Reason for credit', required: true },
        ]} label="Create credit note" submit={async (values) => {
          await requireConfirm('Issue credit note?', 'This posts a credit against the invoice. Confirm the reason and supporting records.', () => send('post', invoicePath('credit'), { date: values.date, reason: values.reason.trim(), key: requestKey() }));
        }} />}
        {canWrite && kind === 'invoice' && selectedInvoice.status === 'issued' && <FormCard title="Record client refund" disabled={busy} initial={{ amount: '', date: today() }} fields={[
          { name: 'amount', label: 'Refund amount in ZAR', type: 'amount', required: true },
          { name: 'date', label: 'Actual refund date', type: 'date', required: true },
          { name: 'reference', label: 'Bank refund reference', required: true },
          { name: 'bank_account_id', label: 'Business or trust bank account', options: bankOptions(data), required: true },
        ]} label="Record refund" submit={async (values) => {
          const amount_cents = cents(values.amount);
          await requireConfirm('Record actual client refund?', `This records an actual refund of ${money(amount_cents)} using reference ${values.reference}. It does not initiate a bank transfer.`, () => send('post', invoicePath('refund'), { amount_cents, date: values.date, reference: values.reference.trim(), bank_account_id: values.bank_account_id, key: requestKey() }));
        }} />}
        {canWrite && kind === 'invoice' && selectedInvoice.status === 'issued' && Number(selectedInvoice.outstanding_cents) > 0 && <FormCard title="Transfer earned fees from trust to business" disabled={busy} initial={{ amount: (selectedInvoice.outstanding_cents / 100).toFixed(2), date: today() }} fields={[
          { name: 'amount', label: 'Fee amount in ZAR', type: 'amount', required: true },
          { name: 'date', label: 'Actual transfer date', type: 'date', required: true },
          { name: 'reference', label: 'Transfer reference', required: true },
          { name: 'bank_account_id', label: 'Trust bank account', options: bankOptions(data, 'trust'), required: true },
          { name: 'business_bank_account_id', label: 'Business bank account', options: bankOptions(data, 'business'), required: true },
        ]} label="Record fee transfer" submit={async (values) => {
          const amount_cents = cents(values.amount);
          await requireConfirm('Record trust-to-business fee transfer?', `This records ${money(amount_cents)} as earned fees transferred from client trust to the business account. Ensure the actual transfer is properly authorized and completed.`, () => send('post', invoicePath('transfer'), { amount_cents, date: values.date, reference: values.reference.trim(), bank_account_id: values.bank_account_id, business_bank_account_id: values.business_bank_account_id, key: requestKey() }));
        }} />}
        {canWrite && kind === 'invoice' && selectedInvoice.status === 'issued' && Number(selectedInvoice.outstanding_cents) > 0 && <ActionButton label="Record a trust deposit" secondary onPress={() => setSection('Trust')} />}
        {canWrite && selectedInvoice.status === 'draft' && <ActionButton danger label="Delete draft" disabled={busy} onPress={() => requireConfirm('Delete draft?', 'Only this unissued draft will be removed. This cannot be undone.', () => send('post', invoicePath('delete'), {}))} />}
      </Card>}
      {writeNotice}
      {canWrite && <FormCard title={`Create ${kind === 'bill' ? 'supplier bill' : 'client invoice'} draft`} disabled={busy} initial={{ kind, issued_on: today(), due_on: today() }} fields={[
        { name: 'contact_id', label: kind === 'bill' ? 'Supplier' : 'Client', options: contacts, required: true },
        { name: 'matter', label: 'Linked matter', options: MatterOptions({ ...data, contacts: data.contacts }) },
        { name: 'issued_on', label: 'Document date', type: 'date', required: true },
        { name: 'due_on', label: 'Due date', type: 'date', required: true },
        ...(kind === 'bill' ? [{ name: 'supplier_reference', label: 'Supplier invoice reference', required: true }] : []),
        { name: 'description', label: 'Line description', required: true },
        { name: 'quantity', label: 'Quantity', type: 'number', defaultValue: '1', required: true },
        { name: 'unit_amount', label: 'Unit price excluding VAT (ZAR)', type: 'amount', required: true },
        { name: 'tax_bps', label: 'VAT rate in basis points (e.g. 1500 for 15%)', type: 'number', defaultValue: data.book.vat_registered ? '1500' : '0', required: true },
        { name: 'notes', label: 'Notes', type: 'textarea' },
      ]} label="Save draft" submit={async (values) => {
        const line = { description: values.description.trim(), quantity: values.quantity, unit_cents: cents(values.unit_amount), tax_bps: Number(values.tax_bps) || 0 };
        if (!Number.isFinite(line.tax_bps) || line.tax_bps < 0 || line.tax_bps > 10000) throw new Error('VAT rate must be between 0 and 10000 basis points.');
        const payload = { kind, contact_id: values.contact_id, ...matterPayload(values.matter), issued_on: values.issued_on, due_on: values.due_on,
          supplier_reference: values.supplier_reference, notes: values.notes, request_key: requestKey(), lines: [line] };
        await send('post', '/api/accounting/invoices', { invoice: payload });
        await refresh();
      }} />}
    </>;
  };

  const billingView = () => <>
    <SectionTitle title="Billing documents" detail="Draft client invoices or supplier bills. Drafts do not post until issued." />
    <View style={styles.actions}>
      <ActionButton label="Client invoices" secondary={billingKind !== 'invoice'} disabled={busy} onPress={() => setBillingKind('invoice')} />
      <ActionButton label="Supplier bills" secondary={billingKind !== 'bill'} disabled={busy} onPress={() => setBillingKind('bill')} />
    </View>
    {invoiceView(billingKind)}
  </>;

  const contactsView = () => <>
    <SectionTitle title="Contacts" detail="Billing clients and suppliers used by invoices and ledgers." />
    <TextInput style={styles.input} placeholder="Search name, email or phone" value={query} onChangeText={setQuery} />
    {filteredContacts.map((contact) => <Card key={contact.id} title={contact.name}>
      <DataRow label="Type" value={titleCase(contact.kind)} /><DataRow label="Email" value={contact.email} />
      <DataRow label="Phone" value={contact.phone} /><DataRow label="Address" value={contact.address} />
      <DataRow label="VAT number" value={contact.vat_number} />
      {canWrite && <FormCard key={`${contact.id}-${contact.updated_at}`} title="Edit contact" disabled={busy} initial={contact} fields={[
        { name: 'name', label: 'Contact name', required: true },
        { name: 'email', label: 'Email', type: 'email' }, { name: 'phone', label: 'Phone' },
        { name: 'address', label: 'Billing address', type: 'textarea', required: true },
        { name: 'vat_number', label: 'VAT number' }, { name: 'bank_details', label: 'Payment details', type: 'textarea' },
      ]} label="Save contact" submit={async (values) => { await send('patch', `/api/accounting/contacts/${contact.id}`, { contact: values }); await refresh(); }} />}
    </Card>)}
    {writeNotice}
    {canWrite && <FormCard title="Add accounting contact" disabled={busy} initial={{ kind: 'client' }} fields={[
      { name: 'name', label: 'Contact name', required: true },
      { name: 'kind', label: 'Contact type', options: ['client', 'supplier'], required: true },
      { name: 'email', label: 'Email', type: 'email' }, { name: 'phone', label: 'Phone' },
      { name: 'address', label: 'Billing address', type: 'textarea', required: true },
      { name: 'vat_number', label: 'VAT number' }, { name: 'bank_details', label: 'Payment details', type: 'textarea' },
    ]} submit={async (values) => { await send('post', '/api/accounting/contacts', { contact: values }); await refresh(); }} />}
  </>;

  const timeView = () => <>
    <SectionTitle title="Billable time" detail="Log time to a client and matter; unbilled entries can be invoiced once." />
    {(data.timers || []).map((timer) => <Card key={timer.id} title={`Timer ${timer.id} · ${timer.description}`}>
      <DataRow label="State" value={timer.running_since ? 'Running' : 'Paused'} /><DataRow label="Client" value={timer.contact_name || timer.contact_id} />
      {canWrite && <View style={styles.actions}>
        <ActionButton label={timer.running_since ? 'Pause' : 'Resume'} secondary disabled={busy} onPress={() => act(() => send('post', `/api/accounting/timers/${timer.id}/${timer.running_since ? 'pause' : 'resume'}`, {}))} />
        <ActionButton label="Log time" disabled={busy} onPress={() => requireConfirm('Log timer?', 'This creates a billable time entry from the timer.', () => send('post', `/api/accounting/timers/${timer.id}/log`, {}))} />
      </View>}
    </Card>)}
    {(data.time_items || []).slice(0, 60).map((item) => {
      const selected = selectedTimeIds.includes(String(item.id));
      return <Pressable key={item.id} disabled={!canWrite || Boolean(item.invoice_id)} onPress={() => setSelectedTimeIds((current) =>
        selected ? current.filter((id) => id !== String(item.id)) : [...current, String(item.id)])}
        style={[styles.listItem, selected && styles.selectedItem]}>
        <View style={styles.flexOne}>
          <Text style={styles.itemTitle}>{item.description}</Text>
          <Text style={styles.muted}>{item.worked_on} · {data.contacts.find((contact) => String(contact.id) === String(item.contact_id))?.name || 'Client'} · {item.minutes} min · {money(item.rate_cents)}/hr</Text>
          <Text style={styles.muted}>{item.invoice_id ? `Invoiced #${item.invoice_id}` : selected ? 'Selected for draft invoice' : 'Unbilled · tap to select'}</Text>
        </View>
      </Pressable>;
    })}
    {canWrite && <FormCard title={`Create invoice from selected time (${selectedTimeIds.length})`} disabled={busy || selectedTimeIds.length === 0} initial={{ issued_on: today(), due_on: today(), tax_bps: data.book.vat_registered ? '1500' : '0' }} fields={[
      { name: 'issued_on', label: 'Invoice date', type: 'date', required: true },
      { name: 'due_on', label: 'Due date', type: 'date', required: true },
      { name: 'tax_bps', label: 'VAT rate in basis points', type: 'number', required: true },
    ]} label="Create time invoice draft" submit={async (values) => {
      const tax_bps = Number(values.tax_bps);
      if (!Number.isInteger(tax_bps) || tax_bps < 0 || tax_bps > 10000) throw new Error('VAT rate must be between 0 and 10000 basis points.');
      await send('post', '/api/accounting/time/bill', { ids: selectedTimeIds, issued_on: values.issued_on, due_on: values.due_on, tax_bps, request_key: requestKey() });
      setSelectedTimeIds([]);
      await refresh();
    }} note="Selected entries must belong to one client and matter. Creating this draft links the selected time entries so they cannot be invoiced twice." />}
    {writeNotice}
    {canWrite && <FormCard title="Log billable time" disabled={busy} initial={{ worked_on: today(), minutes: '60' }} fields={[
      { name: 'contact_id', label: 'Client', options: ContactOptions(data, 'client'), required: true },
      { name: 'matter', label: 'Matter', options: MatterOptions(data) },
      { name: 'worked_on', label: 'Work date', type: 'date', required: true },
      { name: 'description', label: 'Work description', required: true },
      { name: 'minutes', label: 'Minutes', type: 'number', required: true },
      { name: 'rate', label: 'Hourly rate (ZAR)', type: 'amount', required: true },
    ]} submit={async (values) => {
      const minutes = Number(values.minutes);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new Error('Minutes must be between 1 and 1440.');
      await send('post', '/api/accounting/time', { time_item: { contact_id: values.contact_id, ...matterPayload(values.matter), worked_on: values.worked_on,
        description: values.description.trim(), minutes, rate_cents: cents(values.rate) } });
      await refresh();
    }} />}
    {canWrite && <FormCard title="Start a work timer" disabled={busy} initial={{ worked_on: today() }} fields={[
      { name: 'contact_id', label: 'Client', options: ContactOptions(data, 'client'), required: true },
      { name: 'matter', label: 'Matter', options: MatterOptions(data) }, { name: 'worked_on', label: 'Work date', type: 'date', required: true },
      { name: 'description', label: 'Work description', required: true }, { name: 'rate', label: 'Hourly rate (ZAR)', type: 'amount', required: true },
    ]} label="Start timer" submit={async (values) => { await send('post', '/api/accounting/timers', { timer: { contact_id: values.contact_id, ...matterPayload(values.matter),
      worked_on: values.worked_on, description: values.description.trim(), rate_cents: cents(values.rate) } }); await refresh(); }} />}
  </>;

  const transactionView = (trustOnly) => <>
    <SectionTitle title={trustOnly ? 'Trust transactions' : 'Transactions'} detail={trustOnly ? 'Client funds are not practice revenue and do not settle an invoice on receipt.' : 'Record the business transaction that has actually occurred.'} />
    {trustOnly && <Card tone="success" title="Trust is separate from business"><Text style={styles.body}>Use trust receipts only for actual client funds received. Payments require a client, matter, bank reference, and explicit amount.</Text></Card>}
    {(data.entries || []).slice(0, 30).map((entry) => <Card key={entry.id} title={`#${entry.id} · ${entry.posted_on} · ${entry.description}`}>
      <DataRow label="Reference / type" value={`${entry.reference || 'No reference'} · ${titleCase(entry.kind)}`} />
      {(entry.lines || []).map((line, index) => <DataRow key={index} label={`${line.account} ${data.accounts.find((account) => account.code === line.account)?.name || ''}`} value={`Dr ${money(line.debit_cents)} · Cr ${money(line.credit_cents)}`} />)}
      <ActionButton label="Download transaction voucher" secondary disabled={busy} onPress={() => act(() => shareExport(`/api/accounting/entries/${entry.id}/voucher?book_id=${encodeURIComponent(bookId)}`, `accounting-voucher-${entry.id}.pdf`))} />
      {canWrite && !entry.reversed && !entry.reversal_of_id && <FormCard title="Reverse this posted entry" disabled={busy} initial={{ date: today() }} fields={[
        { name: 'date', label: 'Reversal date', type: 'date', required: true },
        { name: 'reason', label: 'Reason for reversal', required: true },
      ]} label="Reverse entry" submit={async (values) => {
        await requireConfirm('Reverse posted entry?', 'This posts an auditable reversing entry. It does not erase the original record.', () => send('post', `/api/accounting/entries/${entry.id}/reverse`, { date: values.date, reason: values.reason.trim(), key: requestKey() }));
      }} />}
    </Card>)}
    {writeNotice}
    {canWrite && <FormCard title={trustOnly ? 'Record client trust deposit / payment' : 'Record a business transaction'} disabled={busy} initial={{ kind: trustOnly ? 'trust_receipt' : 'expense', posted_on: today(), tax: '0', account: '5000' }} fields={[
      { name: 'kind', label: 'Transaction type', options: trustOnly ? ['trust_receipt', 'trust_payment'] : ['expense', 'capital', 'drawings', 'other_income'], required: true },
      ...(trustOnly ? [{ name: 'contact_id', label: 'Client', options: ContactOptions(data, 'client'), required: true },
        { name: 'matter', label: 'Matter allocation', options: MatterOptions(data) },
        { name: 'invoice_id', label: 'Invoice (optional)', options: [{ value: '', label: 'Not allocated to an invoice' }, ...invoices.filter((invoice) => invoice.kind === 'invoice' && invoice.status === 'issued' && invoice.outstanding_cents > 0).map((invoice) => ({ value: invoice.id, label: `${invoice.number} · ${invoice.contact_name}` }))] }]
        : [{ name: 'account', label: 'Expense / asset account', options: (data.accounts || []).filter((item) => item.active !== false && (item.type === 'expense' || item.code === '1500' || item.type === 'asset')).map((item) => ({ value: item.code, label: `${item.code} · ${item.name}` })), required: true },
          { name: 'tax', label: 'Input VAT on expense (ZAR)', type: 'amount', positive: false, defaultValue: '0' }]),
      { name: 'bank_account_id', label: 'Bank account', options: bankOptions(data, trustOnly ? 'trust' : 'business') },
      { name: 'amount', label: 'Actual amount (ZAR)', type: 'amount', required: true },
      { name: 'posted_on', label: 'Actual transaction date', type: 'date', required: true },
      { name: 'description', label: 'Description', required: true }, { name: 'reference', label: 'Actual bank / source reference', required: true },
    ]} label={trustOnly ? 'Record trust movement' : 'Record business transaction'} submit={async (values) => {
      const amount_cents = cents(values.amount);
      const transaction = { kind: values.kind, request_key: requestKey(), amount_cents,
        posted_on: values.posted_on, description: values.description.trim(), reference: values.reference.trim(),
        bank_account_id: values.bank_account_id || null };
      if (trustOnly) Object.assign(transaction, { contact_id: values.contact_id, invoice_id: values.invoice_id || null, ...matterPayload(values.matter) });
      else Object.assign(transaction, { account: values.account, tax_cents: Math.max(0, Math.round(Number(values.tax || 0) * 100)) });
      await requireConfirm('Record actual transaction?', `This posts ${money(amount_cents)} dated ${values.posted_on} with bank/source reference ${values.reference}. It does not initiate a bank transfer.`, () => send('post', '/api/accounting/transactions', { transaction }));
    }} />}
  </>;

  const ledgerView = () => <>
    <SectionTitle title="Ledgers" detail="Read balances from the server ledger for the current year." />
    <View style={styles.actions}>
      <ActionButton label="Business ledger" secondary={ledgerType !== 'business'} disabled={busy} onPress={() => loadLedger('business')} />
      <ActionButton label="Trust ledger" secondary={ledgerType !== 'trust'} disabled={busy} onPress={() => loadLedger('trust')} />
    </View>
    {ledger ? <>
      <Card title={`${titleCase(ledgerType)} ledger · ${ledger.from} to ${ledger.to}`}>
        <DataRow label="Opening net debit" value={money(ledger.opening_cents)} /><DataRow label="Closing net debit" value={money(ledger.closing_cents)} strong />
      </Card>
      {(ledger.lines || []).map((line, index) => <Card key={`${line.entry_id}-${index}`} title={`${line.date} · ${line.description}`}>
        <DataRow label="Journal / account" value={`#${line.entry_id} · ${line.account} ${line.account_name || ''}`} />
        <DataRow label="Bank / contact" value={`${line.bank_name || '—'} · ${line.contact || '—'}`} />
        <DataRow label="Reference" value={line.reference} />
        <DataRow label="Debit / credit / balance" value={`${money(line.debit_cents)} / ${money(line.credit_cents)} / ${money(line.balance_cents)}`} />
      </Card>)}
    </> : <Text style={styles.muted}>Select a ledger to load its entries.</Text>}
  </>;

  const reportsView = () => {
    const report = reportData || data.reports || {};
    return <>
      <SectionTitle title="Financial reports" detail="Select a reporting period. Balance sheet and ageing are as at the end date." />
      <Card title="Reporting period">
        <View style={styles.field}><Text style={styles.label}>From (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Report from date" style={styles.input} value={reportFrom} onChangeText={setReportFrom} placeholder="YYYY-MM-DD" /></View>
        <View style={styles.field}><Text style={styles.label}>Through (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Report through date" style={styles.input} value={reportTo} onChangeText={setReportTo} placeholder="YYYY-MM-DD" /></View>
        <ActionButton label="Run reports" disabled={busy} onPress={() => act(loadReports)} />
        <ActionButton label="Download reports PDF" secondary disabled={busy} onPress={() => act(() => shareExport(`/api/accounting/reports?from=${encodeURIComponent(reportFrom)}&to=${encodeURIComponent(reportTo)}&format=pdf&book_id=${encodeURIComponent(bookId)}`, `practice-financial-reports-${reportTo}.pdf`))} />
      </Card>
      <Text style={styles.muted}>Reports: {report.from || reportFrom} to {report.to || reportTo}. VAT schedules are for accountant review and do not submit a tax return.</Text>
      <Card title="Income statement">
        <DataRow label="Income" value={money(report.income_statement?.income_cents)} />
        <DataRow label="Expenses" value={money(report.income_statement?.expense_cents)} />
        <DataRow label="Profit" value={money(report.income_statement?.profit_cents)} strong />
      </Card>
      <Card title="Business balance sheet">
        <DataRow label="Assets" value={money(report.balance_sheet?.assets_cents)} />
        <DataRow label="Liabilities" value={money(report.balance_sheet?.liabilities_cents)} />
        <DataRow label="Equity" value={money(report.balance_sheet?.equity_cents)} />
      </Card>
      <Card title="VAT schedule">
        <DataRow label="Output VAT" value={money(report.vat?.output_cents)} />
        <DataRow label="Input VAT" value={money(report.vat?.input_cents)} />
        <DataRow label="Net payable" value={money(report.vat?.payable_cents)} strong />
      </Card>
      <Card title={`Trial balance${report.balanced === false ? ' · investigate difference' : ' · balanced'}`}>
        {(report.trial_balance || []).map((row) => <DataRow key={row.account} label={`${row.account} · ${row.name || ''}`} value={`${money(row.debit_cents)} Dr / ${money(row.credit_cents)} Cr`} />)}
      </Card>
      <Card title="Aged debtors and creditors">
        {(report.ageing || []).map((row, index) => <DataRow key={`${row.kind}-${row.id || index}`} label={`${row.number || titleCase(row.kind)} · ${row.contact_name || '—'}`} value={`${money(row.outstanding_cents)} · ${row.days_overdue || 0} days`} />)}
      </Card>
      <Card title="Cash movement">
        {(report.cash_flow || []).map((row) => <DataRow key={row.bank_account_id || row.name} label={row.name} value={`${money(row.opening_cents)} + ${money(row.receipts_cents)} − ${money(row.payments_cents)} = ${money(row.closing_cents)}`} />)}
      </Card>
      <Card title="Trust control">
        <DataRow label="Trust bank ledger" value={money(report.trust_bank_cents)} />
        <DataRow label="Client funds" value={money(report.trust_liability_cents)} />
        <DataRow label="LPFF payable" value={money(report.fund_liability_cents)} />
        <DataRow label="Difference" value={money((Number(report.trust_bank_cents) || 0) - (Number(report.trust_liability_cents) || 0) - (Number(report.fund_liability_cents) || 0))} strong />
      </Card>
      <Card title="Client trust balances">
        {(report.trust || []).filter((row) => Number(row.balance_cents) !== 0).map((row) => <DataRow key={row.id} label={row.name} value={money(row.balance_cents)} />)}
      </Card>
    </>;
  };

  const trustReviewView = () => {
    const result = trustReview?.reconciliation;
    const valid = trustLoadedThrough === trustThrough;
    return <>
      <SectionTitle title="Month-end trust review" detail="Compare trust statements, adjusted bank balances, cashbook, trust control, client balances, and LPFF liability." />
      <Card title="Review month end">
        <View style={styles.field}><Text style={styles.label}>Month end (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Trust review month end" style={styles.input} value={trustThrough} onChangeText={(value) => { setTrustThrough(value); setTrustLoadedThrough(''); }} placeholder="YYYY-MM-DD" /></View>
        <ActionButton label="Prepare trust review" disabled={busy} onPress={() => act(loadTrustReview)} />
      </Card>
      {valid && result && <>
        <Card title={trustReview.review ? `Signed ${new Date(trustReview.review.created_at).toLocaleString()}` : 'Unsigned preview'}>
          <DataRow label="Statement closing balance" value={result.statement_closing_cents == null ? 'Not available' : money(result.statement_closing_cents)} />
          <DataRow label="Outstanding items" value={result.outstanding_cents == null ? 'Not available' : money(result.outstanding_cents)} />
          <DataRow label="Adjusted bank balance" value={result.adjusted_bank_cents == null ? 'Not available' : money(result.adjusted_bank_cents)} />
          <DataRow label="Trust cashbook" value={money(result.cashbook_cents)} />
          <DataRow label="Trust control" value={money(result.control_cents)} />
          <DataRow label="Total client balances" value={money(result.creditors_cents)} />
          <DataRow label="LPFF interest payable" value={money(result.fund_due_cents)} />
        </Card>
        {(result.banks || []).map((bank) => <Card key={bank.bank_account_id} title={bank.name}>
          <DataRow label="Statement closing" value={bank.statement_closing_cents == null ? 'Missing' : money(bank.statement_closing_cents)} />
          <DataRow label="Cashbook" value={money(bank.cashbook_cents)} />
          <DataRow label="Reconciliation" value={bank.finalized ? 'Finalized' : 'Needs reconciliation'} />
        </Card>)}
        {(result.exceptions || []).map((message, index) => <Card key={`${index}-${message}`} tone="warning"><Text style={styles.body}>{message}</Text></Card>)}
        <Card title="Client balances">{(result.creditors || []).map((client) => <DataRow key={client.id} label={client.name} value={money(client.balance_cents)} />)}</Card>
        <Card title="Outstanding items">{(result.outstanding_items || []).map((item, index) => <DataRow key={`${item.bank_name}-${index}`} label={`${item.bank_name || ''} · ${item.date} · ${item.description}`} value={money(item.amount_cents)} />)}</Card>
        <ActionButton secondary label="Download trust review PDF" disabled={busy} onPress={() => act(() => shareExport(`/api/accounting/trust-review?through=${encodeURIComponent(trustThrough)}&format=pdf&book_id=${encodeURIComponent(bookId)}`, `trust-reconciliation-${trustThrough}.pdf`))} />
        {canWrite && canReview && !trustReview.review && <ActionButton label="Sign trust review" disabled={busy || !result.ready} onPress={() => requireConfirm('Sign month-end trust review?', 'The signed review is retained as a permanent snapshot and cannot be changed.', async () => {
          const response = await send('post', '/api/accounting/trust-review', { through: trustThrough });
          setTrustReview(response.data);
        })} />}
      </>}
      <Card title="Previously signed reviews">
        {(data.trust_reviews || []).map((review) => <DataRow key={review.id} label={review.through} value={`${review.reviewer_name || 'Reviewed'} · ${new Date(review.created_at).toLocaleDateString()}`} />)}
      </Card>
    </>;
  };

  const interestView = () => <>
    <SectionTitle title="Trust interest and LPFF" detail="Record gross interest and actual Fund remittances from bank advice. No money is transferred and no return is submitted here." />
    <Card title="Interest reporting period">
      <View style={styles.field}><Text style={styles.label}>From (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Interest report from date" style={styles.input} value={interestFrom} onChangeText={setInterestFrom} /></View>
      <View style={styles.field}><Text style={styles.label}>Through (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Interest report through date" style={styles.input} value={interestTo} onChangeText={setInterestTo} /></View>
      <ActionButton label="Load interest report" disabled={busy} onPress={() => act(loadInterestReport)} />
      <ActionButton label="Download interest and LPFF CSV" secondary disabled={busy} onPress={() => act(() => shareExport(`/api/accounting/interest?from=${encodeURIComponent(interestFrom)}&to=${encodeURIComponent(interestTo)}&format=csv&book_id=${encodeURIComponent(bookId)}`, `trust-interest-lpff-${interestTo}.csv`))} />
    </Card>
    {interestReport && <Card title={`Interest report · ${interestReport.from} to ${interestReport.to}`}>
      {(interestReport.banks || []).map((bank) => <Card key={bank.bank_account_id} title={bank.name}>
        <DataRow label="Opening Fund due" value={money(bank.opening_due_cents)} />
        <DataRow label="Gross interest" value={money(bank.gross_interest_cents)} />
        <DataRow label="Client interest" value={money(bank.client_interest_cents)} />
        <DataRow label="Fund interest" value={money(bank.fund_interest_cents)} />
        <DataRow label="Eligible charges" value={money(bank.recoverable_charges_cents)} />
        <DataRow label="Remitted" value={money(bank.remitted_cents)} />
        <DataRow label="Closing Fund due" value={money(bank.closing_due_cents)} strong />
      </Card>)}
    </Card>}
    {writeNotice}
    {canWrite && <FormCard title="Record interest or Fund movement" disabled={busy} initial={{ kind: 'trust_interest', posted_on: today(), eligible_charge: 'false' }} fields={[
      { name: 'kind', label: 'Operation', options: [
        { value: 'trust_interest', label: 'Gross interest credited' },
        { value: 'lpff_remittance', label: 'Actual LPFF remittance' },
        { value: 'recoverable_interest_charge', label: 'Eligible charge against Fund interest' },
      ], required: true },
      { name: 'bank_account_id', label: 'Trust / investment bank', options: bankOptions(data, 'trust'), required: true },
      { name: 'amount', label: 'Amount in ZAR', type: 'amount', required: true },
      { name: 'posted_on', label: 'Bank advice date', type: 'date', required: true },
      { name: 'description', label: 'Advice description', required: true },
      { name: 'reference', label: 'Bank / LPFF advice reference', required: true },
      { name: 'eligible_charge', label: 'Charge eligibility', options: [
        { value: 'false', label: 'Not a charge / not confirmed' },
        { value: 'true', label: 'Eligible and supported by advice' },
      ] },
    ]} label="Record movement" submit={async (values) => {
      if (values.kind === 'recoverable_interest_charge' && values.eligible_charge !== 'true') throw new Error('Confirm the charge is eligible and supported by advice.');
      const amount_cents = cents(values.amount);
      await requireConfirm('Record actual trust interest movement?', `This records ${money(amount_cents)} dated ${values.posted_on} with reference ${values.reference}. No bank transfer will be initiated.`, () => send('post', '/api/accounting/treasury', { transaction: {
        ...values, amount_cents, request_key: requestKey(),
      } }));
      await loadInterestReport();
    }} note="Fund remittances and eligible charges cannot use client principal or exceed accrued Fund interest. Record only amounts supported by bank or Fund advice." />}
  </>;

  const auditView = () => {
    const exports = (data.audits || []).filter((item) => item.event === 'audit_pack_exported' && String(item.actor_id) === String(access.user_id));
    return <>
      <SectionTitle title="Audit and recovery" detail="Export complete practice records for independent review. An export is not an audit opinion or compliance certificate." />
      <Card title="Download audit package">
        <View style={styles.field}><Text style={styles.label}>From (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Audit package from date" style={styles.input} value={auditFrom} onChangeText={setAuditFrom} /></View>
        <View style={styles.field}><Text style={styles.label}>Through (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Audit package through date" style={styles.input} value={auditTo} onChangeText={setAuditTo} /></View>
        <ActionButton label="Download audit package" disabled={busy} onPress={() => act(() => shareExport(`/api/accounting/audit-pack?from=${encodeURIComponent(auditFrom)}&to=${encodeURIComponent(auditTo)}&book_id=${encodeURIComponent(bookId)}`, `accounting-audit-${auditTo}.tar.gz`))} />
      </Card>
      {access.role === 'auditor' && <FormCard key={exports.length} title="Record independent findings" disabled={busy} fields={[
        { name: 'export_id', label: 'Package reviewed', options: [{ value: '', label: 'Download and review a package first' }, ...exports.map((item) => ({ value: item.id, label: `Export #${item.id} · ${new Date(item.created_at).toLocaleDateString()}` }))], required: true },
        { name: 'verdict', label: 'Conclusion', options: [{ value: 'exceptions', label: 'Exceptions reported' }, { value: 'no_exceptions', label: 'No exceptions reported' }], required: true },
        { name: 'professional_reference', label: 'Professional / signed report reference', required: true },
        { name: 'findings', label: 'Findings and scope limitations', type: 'textarea', required: true },
      ]} label="Record independent review" submit={async (values) => {
        if (values.professional_reference.trim().length < 5 || values.findings.trim().length < 20) throw new Error('Add a report reference and substantive findings before recording the review.');
        await send('post', '/api/accounting/professional-review', values);
        await refresh();
      }} note="Auditor accounts are read-only apart from recording their own immutable review. The platform does not verify reviewer credentials." />}
      <Card title="Recorded independent reviews">
        {(data.audits || []).filter((item) => item.event === 'professional_review').map((item) => <DataRow key={item.id} label={`${new Date(item.created_at).toLocaleString()} · user ${item.actor_id}`} value={`${item.details?.verdict === 'no_exceptions' ? 'No exceptions' : 'Exceptions'} · Export #${item.details?.export_id} · ${item.details?.professional_reference}`} />)}
      </Card>
      <Card tone="warning" title="Operational recovery">
        <Text style={styles.body}>Backup scheduling, offsite storage, key custody, and successful restore checks must be verified with the deployment operator. This screen does not claim that production backups are configured or tested.</Text>
      </Card>
    </>;
  };

  const banksView = () => <>
    <SectionTitle title="Bank accounts" detail="Accounting records only; these are not live bank connections." />
    {(data.bank_accounts || []).map((bank) => <Card key={bank.id} title={bank.name}>
      <DataRow label="Institution / masked account" value={`${bank.institution || '—'} · ${bank.last_four ? `••••${bank.last_four}` : 'masked number not recorded'}`} />
      <DataRow label="Type / status" value={`${titleCase(bank.kind)} · ${bank.active ? 'Active' : 'Inactive'}`} />
      <DataRow label="Ledger balance" value={money(bank.balance_cents)} />
      <DataRow label="LPFF payable" value={money(bank.fund_due_cents)} />
      {owner && canWrite && <FormCard key={`${bank.id}-${bank.updated_at}`} title="Edit account" disabled={busy} initial={{ ...bank, opened_on: bank.opened_on || today(), active: String(bank.active) }} fields={[
        { name: 'name', label: 'Account name', required: true }, { name: 'institution', label: 'Institution' },
        { name: 'last_four', label: 'Last four digits only' },
        { name: 'kind', label: 'Classification', options: ['business', 'trust_current', 'trust_s86_3', 'trust_s86_4'], required: true },
        { name: 'opened_on', label: 'Opening date', type: 'date', required: true },
        { name: 'contact_id', label: 'Designated client (86(4))', options: ContactOptions(data, 'client') },
        { name: 'matter_key', label: 'Designated matter', options: MatterOptions(data) },
        { name: 'instruction_reference', label: 'Written investment instruction reference' },
        { name: 'active', label: 'Account active', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] },
      ]} label="Save account" submit={async (values) => { await send('patch', `/api/accounting/bank-accounts/${bank.id}`, { bank_account: { ...values, active: values.active === 'true' } }); await refresh(); }} />}
    </Card>)}
    {writeNotice}
    {owner && canWrite && <FormCard title="Add bank account" disabled={busy} initial={{ kind: 'business', opened_on: today() }} fields={[
      { name: 'name', label: 'Account name', required: true }, { name: 'institution', label: 'Institution' },
      { name: 'last_four', label: 'Last four digits only' },
      { name: 'kind', label: 'Classification', options: ['business', 'trust_current', 'trust_s86_3', 'trust_s86_4'], required: true },
      { name: 'opened_on', label: 'Opening date', type: 'date', required: true },
      { name: 'contact_id', label: 'Designated client (86(4))', options: ContactOptions(data, 'client') },
      { name: 'instruction_reference', label: 'Written investment instruction reference' },
    ]} submit={async (values) => { await send('post', '/api/accounting/bank-accounts', { bank_account: values }); await refresh(); }} />}
  </>;

  const reconciliationView = () => <>
    <SectionTitle title="Bank reconciliation" detail="Match bank statement lines to existing posted ledger entries; importing never posts transactions." />
    {(data.statements || []).map((item) => <Card key={item.id} title={`Statement ${item.id} · ${item.starts_on} to ${item.ends_on}`}>
      <DataRow label="Account / closing" value={`${item.account === '1300' ? 'Trust' : 'Business'} · ${money(item.closing_cents)}`} />
      <DataRow label="Status" value={item.finalized_at ? 'Finalized' : 'Open'} />
      <ActionButton label="Open statement" secondary disabled={busy} onPress={() => act(async () => { const response = await api.get(`/api/accounting/statements/${item.id}`, { params: { book_id: bookId } }); setStatement(response.data); })} />
    </Card>)}
    {statement && <Card title={`Statement ${statement.statement?.id || ''} reconciliation`}>
      <DataRow label="Ledger" value={money(statement.ledger_cents)} />
      <DataRow label="Difference" value={money(statement.difference_cents)} strong />
      <DataRow label="Unmatched bank lines" value={statement.unmatched_bank_count} />
      {(statement.bank_lines || []).map((line) => <View key={line.id} style={styles.statementLine}>
        <Text style={styles.body}>{line.posted_on} · {line.reference} · {money(line.amount_cents)}</Text>
        {canWrite && !statement.statement?.finalized_at ? <View style={styles.pickerWrap}><Picker selectedValue={String(line.line_id || '')} onValueChange={(value) => act(async () => {
          const response = await api.patch(`/api/accounting/statements/${statement.statement.id}/match`, { bank_line_id: line.id, line_id: value || null }, { params: { book_id: bookId } });
          setStatement(response.data);
        })} style={styles.picker}>
          <Picker.Item label="Unmatched" value="" />
          {(statement.candidates || []).filter((candidate) => Number(candidate.amount_cents) === Number(line.amount_cents)).map((candidate) =>
            <Picker.Item key={candidate.id} value={String(candidate.id)} label={`${candidate.date} · ${candidate.description} · #${candidate.id}`} />)}
          {line.line_id ? <Picker.Item value={String(line.line_id)} label={`Matched journal line #${line.line_id}`} /> : null}
        </Picker></View> : <Text style={styles.muted}>Matched journal line #{line.line_id || '—'}</Text>}
      </View>)}
      {canWrite && !statement.statement?.finalized_at && <ActionButton label="Finalize reconciliation" disabled={busy || statement.unmatched_bank_count > 0 || Number(statement.difference_cents) !== 0}
        onPress={() => requireConfirm('Finalize statement?', 'Finalization locks the reconciliation matches. Confirm the closing balance and all matches are correct.', async () => {
          const response = await send('post', `/api/accounting/statements/${statement.statement.id}/finalize`, {});
          setStatement(response.data);
        })} />}
    </Card>}
    {writeNotice}
    {canWrite && <FormCard title="Import statement CSV" disabled={busy} initial={{ account: '1000', starts_on: today(), ends_on: today(), opening: '0', closing: '0' }} fields={[
      { name: 'account', label: 'Ledger account', options: [{ value: '1000', label: 'Business bank' }, { value: '1300', label: 'Trust bank' }], required: true },
      { name: 'bank_account_id', label: 'Specific bank account', options: bankOptions(data) },
      { name: 'starts_on', label: 'Statement start date', type: 'date', required: true },
      { name: 'ends_on', label: 'Statement end date', type: 'date', required: true },
      { name: 'opening', label: 'Opening balance (ZAR)', type: 'amount', positive: false, required: true },
      { name: 'closing', label: 'Closing balance (ZAR)', type: 'amount', positive: false, required: true },
      { name: 'csv', label: 'CSV contents', type: 'textarea', required: true },
    ]} label="Import statement" submit={async (values) => {
      const opening_cents = Math.round(Number(values.opening) * 100);
      const closing_cents = Math.round(Number(values.closing) * 100);
      if (!Number.isFinite(opening_cents) || !Number.isFinite(closing_cents)) throw new Error('Enter valid opening and closing balances.');
      const response = await send('post', '/api/accounting/statements', { statement: { account: values.account, bank_account_id: values.bank_account_id || null,
        starts_on: values.starts_on, ends_on: values.ends_on, opening_cents, closing_cents, csv: values.csv } });
      setStatement(response.data);
      await refresh();
    }} note="Paste the CSV supplied by your bank. No transactions are created by this import; it only creates statement lines for matching." />}
  </>;

  const migrationView = () => <>
    <SectionTitle title="Vendor-neutral migration import" detail="Transform or export accounting data from any source into canonical JSON. Preview and commit a controlled migration without platform-specific ledger logic." />
    <Card tone="warning" title="Migration safety">
      <Text style={styles.body}>Preview before commit. Duplicate fingerprints are protected. Rollback removes only draft/inactive records created by the import that have not been used or finalized.</Text>
    </Card>
    {canWrite && <FormCard title="Preview canonical migration JSON" disabled={busy} initial={{ json: migrationJson }} fields={[
      { name: 'json', label: 'Canonical migration JSON', type: 'textarea', required: true },
    ]} submit={async (values) => {
      const parsed = JSON.parse(values.json);
      setMigrationJson(values.json);
      const response = await send('post', '/api/accounting/imports/preview', { import: parsed });
      setMigrationPreview(response.data);
    }} />}
    {migrationPreview && <Card title="Import preview">
      <DataRow label="Status" value={migrationPreview.status || 'previewed'} />
      <DataRow label="Source" value={migrationPreview.source_name || 'External accounting system'} />
      <DataRow label="External reference" value={migrationPreview.external_reference || 'None'} />
      {Object.entries(migrationPreview.sections || {}).map(([name, count]) => <DataRow key={name} label={name} value={count} />)}
      {(migrationPreview.errors || []).map((item) => <Text key={item} style={styles.error}>{item}</Text>)}
      {(migrationPreview.warnings || []).map((item) => <Text key={item} style={styles.warning}>{item}</Text>)}
      {canWrite && migrationPreview.ready && migrationPreview.status !== 'committed' && <ActionButton label="Commit import" disabled={busy} onPress={() => requireConfirm(
        'Commit migration import?',
        'This creates the previewed records in the accounting ledger atomically. Review the preview before continuing.',
        async () => {
          const response = await send('post', `/api/accounting/imports/${migrationPreview.id}/commit`, {});
          setMigrationPreview(response.data);
          await refresh();
        },
        'Importing records…',
      )} />}
      {canWrite && migrationPreview.status === 'committed' && <ActionButton label="Rollback import" tone="danger" disabled={busy} onPress={() => requireConfirm(
        'Rollback migration import?',
        'Only records created by this import that remain unused or unfinalized will be removed.',
        async () => {
          const response = await send('post', `/api/accounting/imports/${migrationPreview.id}/rollback`, {});
          setMigrationPreview(response.data);
          await refresh();
        },
      )} />}
    </Card>}
    <Card title="Recent migration imports">
      {(data.accounting_imports || []).length === 0 ? <Text style={styles.muted}>No migration imports yet.</Text> : (data.accounting_imports || []).map((item) => <View key={item.id} style={styles.statementLine}>
        <Text style={styles.itemTitle}>#{item.id} · {item.source_name}</Text>
        <Text style={styles.muted}>{item.status} · {item.external_reference || 'No external reference'} · {item.committed_at || item.created_at}</Text>
      </View>)}
    </Card>
  </>;

  const approvalsView = () => <>
    <SectionTitle title="Payment approvals" detail="Approvals post an accounting record only. They do not execute a bank payment." />
    {instructions.map((record) => <Pressable key={record.id} onPress={() => setSelectedInstructionId(record.id)} style={[styles.listItem, record.status === 'pending' && styles.pendingItem]}>
      <View style={styles.flexOne}><Text style={styles.itemTitle}>PAY-{record.id} · {record.payload?.description}</Text><Text style={styles.muted}>{record.payload?.date} · {titleCase(record.status)}</Text></View>
      <Text style={styles.itemAmount}>{money(record.payload?.lines?.reduce((sum, line) => sum + Math.abs(Number(line.amount_cents) || 0), 0))}</Text>
    </Pressable>)}
    {selectedInstruction && <Card title={`PAY-${selectedInstruction.id} · ${selectedInstruction.payload?.description}`}>
      <DataRow label="Date / reference" value={`${selectedInstruction.payload?.date} · ${selectedInstruction.payload?.reference || 'No reference'}`} />
      <DataRow label="Prepared by" value={selectedInstruction.creator_name} />
      <DataRow label="Beneficiary" value={selectedInstruction.beneficiary?.name} />
      <DataRow label="Authority reference" value={selectedInstruction.beneficiary?.authority_reference || selectedInstruction.payload?.details?.authority_reference} />
      {(selectedInstruction.payload?.lines || []).map((line, index) => <DataRow key={index} label={`${line.account} · ${line.matter_key || 'No matter'}`} value={money(line.amount_cents)} />)}
      {selectedInstruction.status === 'pending' && selectedInstruction.creator_id !== access.user_id && canReview && canWrite && <FormCard title="Independent review" disabled={busy} initial={{ operation: 'approve', verified: 'false' }} fields={[
        { name: 'operation', label: 'Decision', options: [{ value: 'approve', label: 'Approve and post' }, { value: 'reject', label: 'Reject without posting' }], required: true },
        { name: 'verified', label: 'Checks completed', options: [{ value: 'false', label: 'Not verified' }, { value: 'true', label: 'Bank advice, payee, and authority checked' }], required: true },
        { name: 'note', label: 'Review findings (min 10 characters)', type: 'textarea', required: true },
      ]} label="Submit review" submit={async (values) => {
        if (values.note.trim().length < 10) throw new Error('Review findings must be at least 10 characters.');
        if (values.operation === 'approve' && values.verified !== 'true') throw new Error('Complete independent checks before approving.');
        if (!(await confirmAction('Submit review decision?', values.operation === 'approve' ? 'Approving posts the accounting record. Verify the supporting evidence and authority first.' : 'This rejects the instruction without posting.'))) return;
        await send('post', `/api/accounting/payment-instructions/${selectedInstruction.id}/${values.operation}`, { note: values.note.trim(), verified: values.verified === 'true' });
        await refresh();
      }} />}
      {selectedInstruction.status === 'pending' && selectedInstruction.creator_id === access.user_id && <Text style={styles.note}>A different authorized reviewer must review your instruction.</Text>}
      {selectedInstruction.status !== 'pending' && <DataRow label="Review note" value={selectedInstruction.review_note} />}
    </Card>}
  </>;

  const teamView = () => <>
    <SectionTitle title="Team access" detail="Only the practice owner can manage memberships." />
    {(data.memberships || []).map((member) => <Card key={member.id} title={member.name || member.email}>
      <DataRow label="Email / role" value={`${member.email} · ${titleCase(member.role)}`} /><DataRow label="Status" value={member.active ? 'Active' : 'Inactive'} />
      {owner && canWrite && <FormCard key={`${member.id}-${member.updated_at}`} title="Update access" disabled={busy} initial={{ role: member.role, active: String(member.active) }} fields={[
        { name: 'role', label: 'Role', options: ['accountant', 'reviewer', 'auditor'], required: true },
        { name: 'active', label: 'Membership active', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] },
      ]} label="Save access" submit={async (values) => { await send('patch', `/api/accounting/memberships/${member.id}`, { membership: { ...values, active: values.active === 'true' } }); await refresh(); }} />}
    </Card>)}
    {!owner && <Card tone="warning"><Text style={styles.body}>Owner access is required to manage the accounting team.</Text></Card>}
    {owner && canWrite && <FormCard title="Add team member" disabled={busy} initial={{ role: 'accountant', active: 'true' }} fields={[
      { name: 'email', label: 'Existing account email', type: 'email', required: true },
      { name: 'role', label: 'Role', options: ['accountant', 'reviewer', 'auditor'], required: true },
      { name: 'active', label: 'Membership active', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] },
    ]} submit={async (values) => { await send('post', '/api/accounting/memberships', { membership: { ...values, active: values.active === 'true' } }); await refresh(); }} />}
  </>;

  const settingsView = () => <>
    <SectionTitle title="Accounting settings" detail="Practice-wide configuration. Period close is permanent from this workspace." />
    {!owner && <Card tone="warning"><Text style={styles.body}>Owner access is required to change practice settings.</Text></Card>}
    {owner && canWrite && <>
      <FormCard key={`${data.book.id}-${data.book.updated_at}`} title="Practice details" disabled={busy} initial={{ ...data.book,
        vat_registered: String(!!data.book.vat_registered), require_payment_approval: String(!!data.book.require_payment_approval) }} fields={[
        { name: 'name', label: 'Practice legal name', required: true }, { name: 'address', label: 'Practice address', type: 'textarea', required: true },
        { name: 'vat_registered', label: 'VAT registration', options: [{ value: 'false', label: 'Not registered' }, { value: 'true', label: 'Registered' }] },
        { name: 'vat_number', label: 'VAT number' }, { name: 'trust_bank_details', label: 'Trust account payment instructions', type: 'textarea' },
        { name: 'business_bank_details', label: 'Business account payment instructions', type: 'textarea' }, { name: 'terms', label: 'Invoice terms', type: 'textarea' },
        { name: 'require_payment_approval', label: 'Independent payment approval (cannot be disabled after activation)', options: [
          { value: 'false', label: 'Not required' }, { value: 'true', label: 'Required' },
        ] },
      ]} submit={async (values) => {
        if (data.book.require_payment_approval && values.require_payment_approval !== 'true') throw new Error('Independent approval cannot be disabled after activation.');
        await send('patch', '/api/accounting/settings', { book: { ...values, vat_registered: values.vat_registered === 'true', require_payment_approval: values.require_payment_approval === 'true' } });
        await refresh();
      }} note="Independent approval requires an active reviewer. Once enabled, the server prevents disabling it." />
      <FormCard title="Close an accounting period" disabled={busy} initial={{ through: today() }} fields={[
        { name: 'through', label: 'Close through date', type: 'date', required: true },
      ]} label="Close period" submit={async (values) => {
        await requireConfirm('Close accounting period?', 'This blocks new postings on or before the selected date and cannot be undone here. Reconcile all bank accounts, resolve drafts and timers first.', () => send('post', '/api/accounting/close', { through: values.through }));
      }} />
      <Card title="Audit trail">{(data.audits || []).slice(0, 30).map((entry) => <DataRow key={entry.id} label={`${entry.created_at} · ${titleCase(entry.event)}`} value={`${entry.record_reference || '—'} · user ${entry.actor_id || '—'}`} />)}</Card>
    </>}
  </>;

  const content = {
    Overview: overview,
    Matters: mattersView,
    Billing: billingView,
    Contacts: contactsView,
    Time: timeView,
    Transactions: () => transactionView(false),
    Trust: () => transactionView(true),
    Ledgers: ledgerView,
    Reports: reportsView,
    'Trust review': trustReviewView,
    'Interest & LPFF': interestView,
    'Bank accounts': banksView,
    Reconciliation: reconciliationView,
    'Bank reconciliation': reconciliationView,
    'Migration import': migrationView,
    Approvals: approvalsView,
    'Audit & recovery': auditView,
    Team: teamView,
    Settings: settingsView,
  }[section] || overview;

  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={styles.header}>
      <Text style={styles.eyebrow}>ACCOUNTING WORKSPACE</Text>
      <Text style={styles.headerTitle}>{data.book.name || 'Practice books'}</Text>
      <Text style={styles.headerSub}>Trust, billing, business ledgers and review</Text>
      {(data.books || []).length > 1 && <View style={styles.bookPicker}><Picker selectedValue={String(data.book.id)} enabled={!busy} onValueChange={switchBook} style={styles.picker}>
        {data.books.map((book) => <Picker.Item key={book.id} label={book.name} value={String(book.id)} />)}
      </Picker></View>}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.navScroller} contentContainerStyle={styles.nav}>
      {SECTIONS.filter((name) => owner || !['Team', 'Settings'].includes(name)).map((name) => <Pressable key={name} onPress={() => currentSection(name)} style={[styles.navItem, section === name && styles.navItemActive]}>
        <Text style={[styles.navText, section === name && styles.navTextActive]}>{name}</Text>
        {name === 'Approvals' && pendingCount > 0 ? <Text style={styles.badge}>{pendingCount}</Text> : null}
      </Pressable>)}
    </ScrollView>
    {error ? <View style={styles.globalError}><Text accessibilityRole="alert" style={styles.error}>{error}</Text><ActionButton label="Retry" secondary onPress={() => act(() => refresh())} /></View> : null}
    {busy && <View style={styles.busy} accessibilityLiveRegion="polite"><ActivityIndicator size="small" color="#0f2c52" /><Text style={styles.muted}>{busyMessage || 'Updating accounting records…'}</Text></View>}
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      {content()}
      <Text style={styles.footer}>Accounting data is provided by your practice book. Confirm actual amounts and references before recording financial activity.</Text>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f3f6fa' },
  loading: { flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: '#f3f6fa' },
  header: { backgroundColor: '#102d50', paddingHorizontal: 18, paddingTop: 18, paddingBottom: 16 },
  eyebrow: { color: '#f6c453', fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  headerTitle: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 5 },
  headerSub: { color: '#cbd8e8', fontSize: 13, marginTop: 3 },
  bookPicker: { marginTop: 10, backgroundColor: '#fff', borderRadius: 10, overflow: 'hidden' },
  navScroller: { maxHeight: 58, flexGrow: 0, backgroundColor: '#fff', borderBottomColor: '#dce4ef', borderBottomWidth: 1 },
  nav: { paddingHorizontal: 12, paddingVertical: 9, alignItems: 'center', gap: 7 },
  navItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, backgroundColor: '#eef2f7' },
  navItemActive: { backgroundColor: '#f6c453' },
  navText: { color: '#334155', fontSize: 12, fontWeight: '700' },
  navTextActive: { color: '#102d50' },
  badge: { color: '#fff', backgroundColor: '#b42318', overflow: 'hidden', borderRadius: 8, marginLeft: 6, paddingHorizontal: 5, fontSize: 10, fontWeight: '800' },
  content: { padding: 14, paddingBottom: 32, gap: 12 },
  sectionTitle: { marginTop: 2, marginBottom: 2, gap: 3 },
  h2: { color: '#102d50', fontSize: 20, fontWeight: '800' },
  muted: { color: '#64748b', fontSize: 12, lineHeight: 18 },
  body: { color: '#334155', fontSize: 14, lineHeight: 20 },
  card: { backgroundColor: '#fff', borderColor: '#dbe3ec', borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  warningCard: { backgroundColor: '#fff9e9', borderColor: '#f0d48b' },
  successCard: { backgroundColor: '#effaf5', borderColor: '#b9e6d1' },
  cardTitle: { color: '#102d50', fontSize: 15, fontWeight: '800', marginBottom: 2 },
  dataRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e5eaf0', paddingVertical: 4 },
  rowLabel: { color: '#64748b', fontSize: 12, flex: 1 },
  rowValue: { color: '#1e293b', fontSize: 12, fontWeight: '600', flex: 1, textAlign: 'right' },
  strong: { color: '#102d50', fontSize: 14, fontWeight: '800' },
  metrics: { gap: 9 },
  metric: { color: '#102d50', fontSize: 20, fontWeight: '800' },
  queue: { gap: 8 },
  queueItem: { backgroundColor: '#fff', borderRadius: 11, padding: 13, borderWidth: 1, borderColor: '#dbe3ec', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { color: '#1d4ed8', fontWeight: '700', fontSize: 12 },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: '#dbe3ec', borderRadius: 12, padding: 13 },
  selectedItem: { borderColor: '#e8b842', backgroundColor: '#fffbeb' },
  pendingItem: { borderLeftColor: '#d97706', borderLeftWidth: 4 },
  flexOne: { flex: 1 },
  itemTitle: { color: '#102d50', fontWeight: '800', fontSize: 14 },
  itemAmount: { color: '#102d50', fontWeight: '800', fontSize: 12 },
  field: { gap: 5 },
  label: { color: '#334155', fontSize: 12, fontWeight: '700' },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 9, minHeight: 44, paddingHorizontal: 11, paddingVertical: 9, color: '#172033', fontSize: 14 },
  textarea: { minHeight: 90, textAlignVertical: 'top' },
  pickerWrap: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 9, overflow: 'hidden', backgroundColor: '#fff', minHeight: 48, justifyContent: 'center' },
  picker: { color: '#172033', height: 50 },
  note: { color: '#475569', fontSize: 12, lineHeight: 18, backgroundColor: '#f1f5f9', padding: 9, borderRadius: 8 },
  button: { minHeight: 43, borderRadius: 10, backgroundColor: '#102d50', paddingHorizontal: 14, paddingVertical: 11, alignItems: 'center', justifyContent: 'center', marginTop: 3 },
  buttonText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  secondaryButton: { backgroundColor: '#e8eef6' },
  secondaryButtonText: { color: '#102d50' },
  dangerButton: { backgroundColor: '#fff1f0', borderColor: '#f2b8b5', borderWidth: 1 },
  dangerButtonText: { color: '#a61b1b' },
  buttonMuted: { opacity: 0.55 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { color: '#b42318', fontSize: 13, lineHeight: 18 },
  globalError: { paddingHorizontal: 14, paddingTop: 10, gap: 8 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8 },
  statementLine: { padding: 10, borderRadius: 10, backgroundColor: '#f8fafc', gap: 6 },
  footer: { color: '#64748b', fontSize: 11, lineHeight: 16, textAlign: 'center', paddingHorizontal: 8, paddingTop: 8 },
});
