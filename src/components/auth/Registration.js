import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Platform, Linking } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { fetchreg } from '../../redux/auth/registerSlice';
import Toast from 'react-native-toast-message';
import { Picker } from '@react-native-picker/picker';
import * as DocumentPicker from 'expo-document-picker';
import AppTopBar from '../common/AppTopBar';
import { toSafeUploadAsset, validateUploadAsset } from '../../utils/uploadSecurity';
import PasswordInput from './PasswordInput';

const courtGroups = [
  {
    category: 'Superior Courts',
    options: [
      'Constitutional Court',
      'Supreme Court of Appeal',
      'High Court: Eastern Cape Division - Bhisho',
      'High Court: Eastern Cape Division - Makhanda',
      'High Court: Eastern Cape Local Division - Gqeberha',
      'High Court: Eastern Cape Local Division - Mthatha',
      'High Court: Free State Division - Bloemfontein',
      'High Court: Gauteng Division - Pretoria',
      'High Court: Gauteng Local Division - Johannesburg',
      'High Court: KwaZulu-Natal Division - Pietermaritzburg',
      'High Court: KwaZulu-Natal Local Division - Durban',
      'High Court: Limpopo Division - Polokwane',
      'High Court: Limpopo Local Division - Thohoyandou',
      'High Court: Mpumalanga Division - Mbombela',
      'High Court: Mpumalanga Local Division - Middelburg',
      'High Court: Northern Cape Division - Kimberley',
      'High Court: North West Division - Mahikeng',
      'High Court: Western Cape Division - Cape Town',
    ],
  },
  {
    category: 'Specialist Courts',
    options: [
      'Labour Court',
      'Labour Appeal Court',
      'Land Court / Land Claims Court',
      'Electoral Court',
      'Competition Appeal Court',
      'Tax Court',
      'Equality Court',
      'Small Claims Court',
      'Children\'s Court',
      'Maintenance Court',
      'Sexual Offences Court',
      'Commercial Crimes Court',
    ],
  },
  {
    category: 'Magistrates Courts',
    options: [
      'District Magistrate Court - Eastern Cape',
      'District Magistrate Court - Free State',
      'District Magistrate Court - Gauteng',
      'District Magistrate Court - KwaZulu-Natal',
      'District Magistrate Court - Limpopo',
      'District Magistrate Court - Mpumalanga',
      'District Magistrate Court - Northern Cape',
      'District Magistrate Court - North West',
      'District Magistrate Court - Western Cape',
      'Regional Magistrate Court - Eastern Cape',
      'Regional Magistrate Court - Free State',
      'Regional Magistrate Court - Gauteng',
      'Regional Magistrate Court - KwaZulu-Natal',
      'Regional Magistrate Court - Limpopo',
      'Regional Magistrate Court - Mpumalanga',
      'Regional Magistrate Court - Northern Cape',
      'Regional Magistrate Court - North West',
      'Regional Magistrate Court - Western Cape',
    ],
  },
  {
    category: 'Forums and Tribunals',
    options: [
      'CCMA',
      'Bargaining Council',
      'Companies Tribunal',
      'Consumer Tribunal',
      'Rental Housing Tribunal',
      'Appeal Board / Administrative Tribunal',
    ],
  },
];

const expertiseGroups = [
  { category: 'Litigation and Dispute Resolution', options: ['Civil Litigation', 'Criminal Law', 'Commercial Litigation', 'Constitutional Law', 'Administrative Law', 'Appeals and Reviews', 'Alternative Dispute Resolution', 'Arbitration', 'Mediation', 'Debt Collection'] },
  { category: 'People and Family', options: ['Family Law', 'Divorce Law', 'Child Law', 'Maintenance Law', 'Domestic Violence', 'Deceased Estates', 'Wills and Trusts', 'Immigration Law', 'Personal Injury Law', 'Medical Negligence'] },
  { category: 'Business and Commercial', options: ['Corporate Law', 'Commercial Law', 'Contract Law', 'Company Secretarial', 'Mergers and Acquisitions', 'Insolvency and Business Rescue', 'Banking and Finance Law', 'Insurance Law', 'Tax Law', 'Competition Law', 'Consumer Protection'] },
  { category: 'Property and Work', options: ['Property Law', 'Conveyancing', 'Real Estate Law', 'Land Reform', 'Sectional Title Law', 'Construction Law', 'Labour Law', 'Employment Law', 'Pension Law'] },
  { category: 'Regulated and Specialist', options: ['Intellectual Property', 'Information Technology Law', 'Data Protection and POPIA', 'Media and Entertainment Law', 'Environmental Law', 'Mining Law', 'Energy Law', 'Transport Law', 'Maritime Law', 'Aviation Law', 'Public Procurement', 'Municipal Law', 'Education Law', 'Healthcare Law', 'Sports Law'] },
];

const filterGroups = (groups, search) => {
  const query = search.trim().toLowerCase();
  if (!query) return groups;

  return groups
    .map((group) => ({
      ...group,
      options: group.options.filter((option) => `${group.category} ${option}`.toLowerCase().includes(query)),
    }))
    .filter((group) => group.options.length > 0);
};

const practitionerServicePackages = [
  { key: 'matters', label: 'Matters', price: 1000, legacyPlan: 'basic', services: ['new_cases'], summary: 'Lead intake, client matching and new matter acquisition.' },
  { key: 'virtual_office', label: 'Virtual Office', price: 1500, legacyPlan: 'classic', services: ['virtual_office'], summary: 'Reception, appointments, callbacks and office coordination.' },
  { key: 'accounting', label: 'Accounting', price: 1500, legacyPlan: 'golden', services: ['accounting'], summary: 'Virtual Accountant, trust and business books, approvals and reporting.' },
  { key: 'matters_virtual_office', label: 'Matters + Virtual Office', price: 2000, legacyPlan: 'golden', services: ['new_cases', 'virtual_office'], summary: 'Bundle the intake and operations workspace for a lower combined rate.' },
  { key: 'matters_accounting', label: 'Matters + Accounting', price: 2000, legacyPlan: 'golden', services: ['new_cases', 'accounting'], summary: 'Bundle matters with the accounting workspace for a lower combined rate.' },
  { key: 'virtual_office_accounting', label: 'Virtual Office + Accounting', price: 2000, legacyPlan: 'golden', services: ['virtual_office', 'accounting'], summary: 'Bundle operations and accounting for a lower combined rate.' },
  { key: 'all_three', label: 'All three services', price: 2500, legacyPlan: 'golden', services: ['new_cases', 'virtual_office', 'accounting'], summary: 'Full access across the platform: matters, virtual office and accounting.' },
];

const southAfricanBanks = [
  { name: 'Absa', branchCode: '632005' },
  { name: 'African Bank', branchCode: '430000' },
  { name: 'Bank Zero', branchCode: '888000' },
  { name: 'Capitec Bank', branchCode: '470010' },
  { name: 'Discovery Bank', branchCode: '679000' },
  { name: 'First National Bank (FNB)', branchCode: '250655' },
  { name: 'Investec Bank', branchCode: '580105' },
  { name: 'Nedbank', branchCode: '198765' },
  { name: 'Standard Bank', branchCode: '051001' },
  { name: 'TymeBank', branchCode: '678910' },
];

const agreementLabels = {
  practitioner_sla: 'Practitioner SLA',
  fee_schedule: 'Fee Schedule',
  privacy_notice: 'Privacy Notice',
  payment_mandate: 'Payment Mandate',
};

const FRONTEND_URL = process.env.EXPO_PUBLIC_FRONTEND_URL || 'https://sharuh-law-frontend.onrender.com';

const Registration = ({ navigation }) => {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    password_confirmation: '',
    name: '',
    account_type: 'client',
    practice_name: '',
    people_count: '',
    role: 'client',
    phone_number: '',
    practice_address: '',
    license_number: '',
    experience_years: '',
    rate: '',
    preferred_court: [],
    areas_of_expertise: [],
    admission_enrollment_order: null,
    good_standing_letter: null,
    fidelity_fund_certificate: null,
    id_document: null,
    registration_fee_pop: null,
    fnb_referral_plan: 'basic',
    practitioner_service_package: 'matters',
    service_access: ['new_cases'],
    fnb_mandate_account_holder: '',
    fnb_mandate_account_number: '',
    fnb_mandate_account_type: 'cheque',
    fnb_mandate_branch_code: '',
    fnb_mandate_bank_name: '',
    fnb_debit_mandate_accepted: false,
    engagement_form: null,
    client_id_document: null,
    client_proof_of_address: null,
    agreement_acceptances: {
      practitioner_sla: false,
      fee_schedule: false,
      privacy_notice: false,
      payment_mandate: false,
    },
  });

  const dispatch = useDispatch();
  const { isLoading } = useSelector((state) => state.sign_up);
  const [courtSearch, setCourtSearch] = useState('');
  const [expertiseSearch, setExpertiseSearch] = useState('');
  const [openSelector, setOpenSelector] = useState(null);
  const filteredCourtGroups = filterGroups(courtGroups, courtSearch);
  const filteredExpertiseGroups = filterGroups(expertiseGroups, expertiseSearch);
  const selectedServicePackage = practitionerServicePackages.find((item) => item.key === formData.practitioner_service_package) || practitionerServicePackages[0];
  const selectedServiceAccess = formData.service_access || selectedServicePackage.services;

  const handleChange = (name, value) => {
    const nextValue = ['fnb_mandate_account_number', 'fnb_mandate_branch_code'].includes(name)
      ? String(value).replace(/\D/g, '')
      : value;
    if (name === 'account_type') {
      setFormData((current) => ({
        ...current,
        account_type: value,
        role: value === 'client' ? 'client' : 'lawyer',
      }));
      return;
    }
    setFormData({ ...formData, [name]: nextValue });
  };

  const handleBankChange = (bankName) => {
    const bank = southAfricanBanks.find((item) => item.name === bankName);
    setFormData((current) => ({
      ...current,
      fnb_mandate_bank_name: bank?.name || '',
      fnb_mandate_branch_code: bank?.branchCode || '',
    }));
  };

  const handleServicePackage = (packageKey) => {
    const option = practitionerServicePackages.find((item) => item.key === packageKey);
    if (!option) return;
    setFormData((current) => ({
      ...current,
      practitioner_service_package: option.key,
      service_access: option.services,
      fnb_referral_plan: option.legacyPlan,
    }));
  };

  const openAgreement = async (agreement = 'practitioner-sla') => {
    try {
      await Linking.openURL(`${FRONTEND_URL}/terms#${agreement}`);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Unable to open the agreement', text2: error.message });
    }
  };

  const pickDocument = async (fieldName) => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
      });
      if (result.assets && result.assets[0]) {
        const error = validateUploadAsset(result.assets[0]);
        if (error) {
          Toast.show({ type: 'error', text1: error });
          return;
        }
        setFormData({ ...formData, [fieldName]: toSafeUploadAsset(result.assets[0]) });
        Toast.show({ type: 'success', text1: 'Document selected' });
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Document picker cancelled' });
    }
  };

  const toggleSelection = (field, value) => {
    setFormData((current) => {
      const selected = current[field];
      const next = selected.includes(value)
        ? selected.filter((item) => item !== value)
        : [...selected, value];

      return { ...current, [field]: next };
    });
  };

  const toUploadFile = async (value) => {
    if (!value || !value.uri) return null;

    if (Platform.OS === 'web') {
      try {
        const response = await fetch(value.uri);
        const blob = await response.blob();
        return new File([blob], value.name || 'document.pdf', {
          type: value.mimeType || value.type || 'application/pdf',
        });
      } catch (error) {
        console.warn('Unable to convert file to web File object:', error);
      }
    }

    return {
      uri: value.uri,
      type: value.mimeType || value.type || 'application/pdf',
      name: value.name || 'document.pdf',
    };
  };

  const handleSubmit = async () => {
    try {
      // Validate required fields
      if (!formData.name.trim() || !formData.email.trim() || !formData.password || !formData.password_confirmation) {
        Toast.show({
          type: 'error',
          text1: 'Please fill in all required fields',
        });
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
        Toast.show({ type: 'error', text1: 'Enter a valid email address' });
        return;
      }

      if (formData.password.length < 6) {
        Toast.show({ type: 'error', text1: 'Password must be at least 6 characters' });
        return;
      }

      if (formData.password !== formData.password_confirmation) {
        Toast.show({
          type: 'error',
          text1: 'Passwords do not match',
        });
        return;
      }

      if (formData.account_type === 'practice') {
        const peopleCount = Number(formData.people_count);
        if (!formData.practice_name.trim()) {
          Toast.show({ type: 'error', text1: 'Enter your practice name' });
          return;
        }
        if (!Number.isInteger(peopleCount) || peopleCount < 1) {
          Toast.show({ type: 'error', text1: 'Enter a valid number of people in the practice' });
          return;
        }
      }

      if (formData.role === 'lawyer' && !formData.registration_fee_pop) {
        Toast.show({
          type: 'error',
          text1: 'Upload POP for the EFT registration fee',
        });
        return;
      }

      if (formData.role === 'lawyer') {
        const requiredDocuments = [
          ['admission_enrollment_order', 'Admission and Enrollment Order'],
          ['good_standing_letter', 'Good Standing Letter'],
          ['fidelity_fund_certificate', 'Fidelity Fund Certificate'],
          ['id_document', 'Identity Document'],
        ];
        const missingDocument = requiredDocuments.find(([field]) => !formData[field]);
        if (missingDocument) {
          Toast.show({ type: 'error', text1: `Upload your ${missingDocument[1]}` });
          return;
        }

        const requiredProfileFields = [
          ['license_number', 'License number'],
          ['phone_number', 'Phone number'],
          ['practice_address', 'Practice address'],
          ['experience_years', 'Years of experience'],
          ['rate', 'Hourly rate'],
        ];
        const missingProfileField = requiredProfileFields.find(([field]) => !String(formData[field] || '').trim());
        if (missingProfileField) {
          Toast.show({ type: 'error', text1: `${missingProfileField[1]} is required` });
          return;
        }

        if (formData.preferred_court.length === 0) {
          Toast.show({
            type: 'error',
            text1: 'Select at least one court',
          });
          return;
        }

        if (formData.areas_of_expertise.length === 0) {
          Toast.show({
            type: 'error',
            text1: 'Select at least one expertise area',
          });
          return;
        }

        const missingMandate =
          !formData.fnb_mandate_account_holder ||
          !formData.fnb_mandate_account_number ||
          !formData.fnb_mandate_account_type ||
          !formData.fnb_mandate_branch_code ||
          !formData.fnb_mandate_bank_name;

        if (missingMandate) {
          Toast.show({
            type: 'error',
            text1: 'Complete the FNB mandate details',
          });
          return;
        }

        if (!formData.fnb_debit_mandate_accepted) {
          Toast.show({
            type: 'error',
            text1: 'Accept the FNB debit mandate',
          });
          return;
        }

        if (Object.values(formData.agreement_acceptances).some((accepted) => !accepted)) {
          Toast.show({
            type: 'error',
            text1: 'Accept all current LEGAL SUISE agreement terms',
          });
          return;
        }
      } else {
        const requiredDocuments = [
          ['engagement_form', 'Engagement Form'],
          ['client_id_document', 'Identity Document'],
          ['client_proof_of_address', 'Proof of Address'],
        ];
        const missingDocument = requiredDocuments.find(([field]) => !formData[field]);
        if (missingDocument) {
          Toast.show({ type: 'error', text1: `Upload your ${missingDocument[1]}` });
          return;
        }
      }

      const data = new FormData();

      for (const [key, value] of Object.entries(formData)) {
        if (key === 'account_type') {
          data.append('user[practice_account]', String(formData.account_type === 'practice'));
          continue;
        }
        if (['practice_name', 'people_count'].includes(key) && formData.account_type !== 'practice') {
          continue;
        }
        if (value === null || value === undefined || value === '') continue;

        if (value && typeof value === 'object' && 'uri' in value) {
          const uploadFile = await toUploadFile(value);
          if (uploadFile) {
            data.append(`user[${key}]`, uploadFile);
          }
          continue;
        }

        if (key === 'agreement_acceptances') {
          Object.entries(value).forEach(([agreement, accepted]) => {
            data.append(`user[agreement_acceptances][${agreement}]`, String(accepted));
          });
          continue;
        }

        data.append(`user[${key}]`, Array.isArray(value) ? value.join(', ') : value);
      }

      console.log('=== Registration Form Data ===');
      console.log('Role:', formData.role);
      console.log('Name:', formData.name);
      console.log('Email:', formData.email);
      console.log('Phone:', formData.phone_number);

      dispatch(fetchreg(data))
        .unwrap()
        .then((user) => {
          Toast.show({
            type: 'success',
            text1: 'Registration successful!',
          });

          if (user.role === 'lawyer') {
            navigation.navigate('PendingApproval');
          } else {
            navigation.navigate('Login');
          }
        })
        .catch((error) => {
          console.error('=== Registration Error ===');
          console.error('Error:', error);
          console.error('Error message:', error?.message);
          console.error('Error response:', error?.response?.data);
          
          const errorMessage =
            error?.response?.data?.message ||
            error?.message ||
            error?.error ||
            (Array.isArray(error?.errors) ? error.errors.join(', ') : null) ||
            'Registration failed. Please review your details.';
          
          Toast.show({
            type: 'error',
            text1: 'Registration Error',
            text2: errorMessage,
            duration: 4000,
          });
        });
    } catch (error) {
      console.error('=== Unexpected Error ===', error);
      Toast.show({
        type: 'error',
        text1: 'Unexpected error during registration',
        text2: error.message,
      });
    }
  };

  return (
    <View style={styles.screen}>
      <AppTopBar showBack />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.formContainer}>
          <Text style={styles.eyebrow}>Join the Legal Suise network</Text>
          <Text style={styles.title}>Create your account</Text>
          <Text style={styles.sectionTitle}>Account information</Text>
          <Text style={styles.helperText}>Create your login and choose how you will use LEGAL SUISE.</Text>
          <TextInput
            style={styles.input}
            placeholder="Email *"
            value={formData.email}
            onChangeText={(value) => handleChange('email', value)}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <PasswordInput
            placeholder="Password *"
            value={formData.password}
            onChangeText={(value) => handleChange('password', value)}
            wrapperStyle={styles.passwordWrapper}
            inputStyle={styles.passwordField}
            toggleStyle={styles.toggle}
          />
          <PasswordInput
            placeholder="Confirm Password *"
            value={formData.password_confirmation}
            onChangeText={(value) => handleChange('password_confirmation', value)}
            wrapperStyle={styles.passwordWrapper}
            inputStyle={styles.passwordField}
            toggleStyle={styles.toggle}
          />
          <TextInput
            style={styles.input}
            placeholder={formData.account_type === 'practice' ? 'Sole proprietor / registering practitioner name *' : 'Full Name *'}
            value={formData.name}
            onChangeText={(value) => handleChange('name', value)}
          />
          <View style={styles.pickerContainer}>
            <Text style={styles.label}>Register as:</Text>
            <Picker
              selectedValue={formData.account_type}
              onValueChange={(value) => handleChange('account_type', value)}
              style={styles.picker}
            >
              <Picker.Item label="Client" value="client" />
              <Picker.Item label="Individual practitioner" value="practitioner" />
              <Picker.Item label="Practice / law firm" value="practice" />
            </Picker>
          </View>
          {formData.account_type === 'practice' && (
            <>
              <TextInput
                style={styles.input}
                placeholder="Practice name *"
                value={formData.practice_name}
                onChangeText={(value) => handleChange('practice_name', value)}
                maxLength={200}
              />
              <TextInput
                style={styles.input}
                placeholder="How many people are in the practice? *"
                value={formData.people_count}
                onChangeText={(value) => handleChange('people_count', value)}
                keyboardType="number-pad"
              />
            </>
          )}

        {/* Lawyer-specific fields */}
        {formData.role === 'lawyer' && (
          <>
            <Text style={styles.sectionTitle}>Subscription and payment</Text>
            <Text style={styles.helperText}>Choose your platform tier and provide the debit mandate details.</Text>
            <View style={styles.infoPanel}>
              <Text style={styles.infoTitle}>Practitioner subscription</Text>
              <Text style={styles.infoText}>
                Choose the package you need. Any two-service combination is R2,000, and the full three-service package is R2,500. Subscription fees are payable under the Practitioner Agreement and do not guarantee work or a client mandate.
              </Text>
            </View>
            {practitionerServicePackages.map((plan) => {
              const selected = formData.practitioner_service_package === plan.key;
              return (
                <TouchableOpacity
                  key={plan.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.packageOption, selected && styles.packageOptionSelected]}
                  onPress={() => handleServicePackage(plan.key)}
                >
                  <View style={styles.packageOptionCopy}>
                    <Text style={styles.packageOptionTitle}>{plan.label}</Text>
                    <Text style={styles.packageOptionText}>{plan.summary}</Text>
                  </View>
                  <Text style={styles.packagePrice}>R{plan.price.toLocaleString()}</Text>
                </TouchableOpacity>
              );
            })}
            <View style={styles.packageSummaryPanel}>
              <Text style={styles.packageSummaryTitle}>Selected package</Text>
              <Text style={styles.packageSummaryText}>{selectedServicePackage.label} — R{selectedServicePackage.price.toLocaleString()}/month</Text>
              <Text style={styles.packageSummaryText}>Services: {selectedServiceAccess.join(', ').replace(/_/g, ' ')}</Text>
            </View>
            <Text style={styles.sectionTitle}>Debit mandate</Text>
            <Text style={styles.infoText}>
              FNB processes the collection mandate, but you may provide the bank account you use. Enter your own bank details below to authorise lawful fees under the selected platform tier.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Account Holder Name *"
              value={formData.fnb_mandate_account_holder}
              onChangeText={(value) => handleChange('fnb_mandate_account_holder', value)}
            />
            <TextInput
              style={styles.input}
              placeholder="Your Account Number *"
              value={formData.fnb_mandate_account_number}
              onChangeText={(value) => handleChange('fnb_mandate_account_number', value)}
              keyboardType="number-pad"
              maxLength={12}
            />
            <View style={styles.pickerContainer}>
              <Text style={styles.label}>Account Type: *</Text>
              <Picker
                selectedValue={formData.fnb_mandate_account_type}
                onValueChange={(value) => handleChange('fnb_mandate_account_type', value)}
                style={styles.picker}
              >
                <Picker.Item label="Cheque / Current" value="cheque" />
                <Picker.Item label="Savings" value="savings" />
                <Picker.Item label="Business" value="business" />
              </Picker>
            </View>
            <View style={styles.pickerContainer}>
              <Text style={styles.label}>Bank: *</Text>
              <Picker
                selectedValue={formData.fnb_mandate_bank_name}
                onValueChange={handleBankChange}
                style={styles.picker}
              >
                <Picker.Item label="Select your bank" value="" />
                {southAfricanBanks.map((bank) => (
                  <Picker.Item key={bank.name} label={bank.name} value={bank.name} />
                ))}
              </Picker>
            </View>
            <TextInput
              style={[styles.input, styles.readOnlyInput]}
              placeholder="Universal Branch Code"
              value={formData.fnb_mandate_branch_code}
              editable={false}
            />
            <TouchableOpacity
              style={styles.checkboxRow}
              onPress={() => handleChange('fnb_debit_mandate_accepted', !formData.fnb_debit_mandate_accepted)}
            >
              <View style={[styles.checkbox, formData.fnb_debit_mandate_accepted && styles.checkboxChecked]}>
                {formData.fnb_debit_mandate_accepted ? <Text style={styles.checkboxTick}>OK</Text> : null}
              </View>
              <Text style={styles.checkboxText}>
                I authorise LEGAL SUISE to collect lawful fees under the selected platform tier and payment mandate.
              </Text>
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>Agreements and compliance</Text>
            <Text style={styles.helperText}>Review the terms and upload the documents needed to verify your practice.</Text>
            <View style={styles.infoPanel}>
              <Text style={styles.infoTitle}>Read and accept the Practitioner Agreement</Text>
              <Text style={styles.infoText}>Review the terms before accepting:</Text>
              <TouchableOpacity onPress={() => openAgreement()}>
                <Text style={styles.agreementLink}>Open the Practitioner SLA and current terms</Text>
              </TouchableOpacity>
              {Object.keys(formData.agreement_acceptances).map((agreement) => (
                <TouchableOpacity
                  key={agreement}
                  style={styles.checkboxRow}
                  onPress={() => setFormData({
                    ...formData,
                    agreement_acceptances: {
                      ...formData.agreement_acceptances,
                      [agreement]: !formData.agreement_acceptances[agreement],
                    },
                  })}
                >
                  <View style={[styles.checkbox, formData.agreement_acceptances[agreement] && styles.checkboxChecked]}>
                    {formData.agreement_acceptances[agreement] ? <Text style={styles.checkboxTick}>OK</Text> : null}
                  </View>
                  <View style={styles.agreementCopy}>
                    <Text style={styles.checkboxText}>I accept the current LEGAL SUISE {agreementLabels[agreement]}.</Text>
                    <TouchableOpacity onPress={() => openAgreement(agreement)}>
                      <Text style={styles.agreementLink}>Read {agreementLabels[agreement]}</Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.infoPanelWarning}>
              <Text style={styles.infoTitleWarning}>Pay the R250 registration fee by EFT</Text>
              <Text style={styles.infoTextWarning}>After payment, upload your proof of payment below. The POP will be reviewed together with your practitioner application.</Text>
            </View>
            <Text style={styles.label}>R250 Registration Fee POP *</Text>
            <TouchableOpacity style={styles.documentButton} onPress={() => pickDocument('registration_fee_pop')}>
              <Text style={styles.documentButtonText}>
                {formData.registration_fee_pop?.name || 'Upload POP for EFT registration fee'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.label}>Admission &amp; Enrollment Order *</Text>
            <TouchableOpacity style={styles.documentButton} onPress={() => pickDocument('admission_enrollment_order')}>
              <Text style={styles.documentButtonText}>
                {formData.admission_enrollment_order?.name || 'Upload Admission & Enrollment Order'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.label}>Good Standing Letter *</Text>
            <TouchableOpacity style={styles.documentButton} onPress={() => pickDocument('good_standing_letter')}>
              <Text style={styles.documentButtonText}>
                {formData.good_standing_letter?.name || 'Upload Good Standing Letter'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.label}>Fidelity Fund Certificate *</Text>
            <TouchableOpacity style={styles.documentButton} onPress={() => pickDocument('fidelity_fund_certificate')}>
              <Text style={styles.documentButtonText}>
                {formData.fidelity_fund_certificate?.name || 'Upload Fidelity Fund Certificate'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.label}>Identity Document *</Text>
            <TouchableOpacity style={styles.documentButton} onPress={() => pickDocument('id_document')}>
              <Text style={styles.documentButtonText}>
                {formData.id_document?.name || 'Upload Identity Document'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>Professional profile</Text>
            <Text style={styles.helperText}>Add the details clients will use to understand your practice.</Text>
            <TextInput
              style={styles.input}
              placeholder="License Number *"
              value={formData.license_number}
              onChangeText={(value) => handleChange('license_number', value)}
            />

            <TextInput
              style={styles.input}
              placeholder="Phone Number *"
              value={formData.phone_number}
              onChangeText={(value) => handleChange('phone_number', value)}
              keyboardType="phone-pad"
            />

            <TextInput
              style={styles.input}
              placeholder="Practice Address *"
              value={formData.practice_address}
              onChangeText={(value) => handleChange('practice_address', value)}
            />

            <TextInput
              style={styles.input}
              placeholder="Years of Experience *"
              value={formData.experience_years}
              onChangeText={(value) => handleChange('experience_years', value)}
              keyboardType="number-pad"
            />

            <TextInput
              style={styles.input}
              placeholder="Hourly Rate (ZAR) *"
              value={formData.rate}
              onChangeText={(value) => handleChange('rate', value)}
              keyboardType="decimal-pad"
            />

            <Text style={styles.sectionTitle}>Practice areas</Text>
            <Text style={styles.helperText}>Help clients find the right practitioner by selecting your courts and expertise.</Text>
            <Text style={styles.label}>Courts you appear in *</Text>
            <TouchableOpacity
              style={styles.dropdownButton}
              onPress={() => setOpenSelector(openSelector === 'courts' ? null : 'courts')}
            >
              <Text style={formData.preferred_court.length ? styles.dropdownValue : styles.dropdownPlaceholder}>
                {formData.preferred_court.length ? `${formData.preferred_court.length} selected` : 'Select courts'}
              </Text>
              <View style={[styles.dropdownActionBox, openSelector === 'courts' && styles.dropdownActionOpen]}>
                <Text style={styles.dropdownAction}>⌄</Text>
              </View>
            </TouchableOpacity>
            {formData.preferred_court.length > 0 && (
              <View style={styles.chipContainer}>
                {formData.preferred_court.map((court) => (
                  <TouchableOpacity
                    key={court}
                    style={styles.selectionChip}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${court}`}
                    onPress={() => toggleSelection('preferred_court', court)}
                  >
                    <Text style={styles.selectionChipText}>{court}  x</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {openSelector === 'courts' && (
              <View style={styles.selectionPanel}>
                <TextInput
                  style={styles.input}
                  placeholder="Filter courts by name or category"
                  value={courtSearch}
                  onChangeText={setCourtSearch}
                />
                {filteredCourtGroups.length === 0 && <Text style={styles.helperText}>No matches found.</Text>}
                {filteredCourtGroups.map((group) => (
                  <View key={group.category} style={styles.selectionGroup}>
                    <Text style={styles.groupTitle}>{group.category}</Text>
                    {group.options.map((court) => {
                      const selected = formData.preferred_court.includes(court);
                      return (
                        <TouchableOpacity
                          key={court}
                          style={[styles.optionRow, selected && styles.optionRowSelected]}
                          onPress={() => toggleSelection('preferred_court', court)}
                        >
                          <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{court}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>
            )}

            <Text style={styles.label}>Areas of expertise *</Text>
            <TouchableOpacity
              style={styles.dropdownButton}
              onPress={() => setOpenSelector(openSelector === 'expertise' ? null : 'expertise')}
            >
              <Text style={formData.areas_of_expertise.length ? styles.dropdownValue : styles.dropdownPlaceholder}>
                {formData.areas_of_expertise.length ? `${formData.areas_of_expertise.length} selected` : 'Select expertise areas'}
              </Text>
              <View style={[styles.dropdownActionBox, openSelector === 'expertise' && styles.dropdownActionOpen]}>
                <Text style={styles.dropdownAction}>⌄</Text>
              </View>
            </TouchableOpacity>
            {formData.areas_of_expertise.length > 0 && (
              <View style={styles.chipContainer}>
                {formData.areas_of_expertise.map((area) => (
                  <TouchableOpacity
                    key={area}
                    style={styles.selectionChip}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${area}`}
                    onPress={() => toggleSelection('areas_of_expertise', area)}
                  >
                    <Text style={styles.selectionChipText}>{area}  x</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {openSelector === 'expertise' && (
              <View style={styles.selectionPanel}>
                <TextInput
                  style={styles.input}
                  placeholder="Filter expertise areas"
                  value={expertiseSearch}
                  onChangeText={setExpertiseSearch}
                />
                {filteredExpertiseGroups.length === 0 && <Text style={styles.helperText}>No matches found.</Text>}
                {filteredExpertiseGroups.map((group) => (
                  <View key={group.category} style={styles.selectionGroup}>
                    <Text style={styles.groupTitle}>{group.category}</Text>
                    {group.options.map((area) => {
                      const selected = formData.areas_of_expertise.includes(area);
                      return (
                        <TouchableOpacity
                          key={area}
                          style={[styles.optionRow, selected && styles.optionRowSelected]}
                          onPress={() => toggleSelection('areas_of_expertise', area)}
                        >
                          <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{area}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>
            )}

          </>
        )}

        {/* Client-specific fields */}
        {formData.role === 'client' && (
          <>
            <Text style={styles.sectionTitle}>Verification documents</Text>
            <Text style={styles.helperText}>Upload the documents needed to complete your client profile.</Text>
            <Text style={styles.label}>Engagement Form *</Text>
            <TouchableOpacity
              style={styles.documentButton}
              onPress={() => pickDocument('engagement_form')}
            >
              <Text style={styles.documentButtonText}>
                {formData.engagement_form?.name || 'Upload Engagement Form'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.label}>Identity Document *</Text>
            <TouchableOpacity
              style={styles.documentButton}
              onPress={() => pickDocument('client_id_document')}
            >
              <Text style={styles.documentButtonText}>
                {formData.client_id_document?.name || 'Upload Identity Document'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.label}>Proof of Address *</Text>
            <TouchableOpacity
              style={styles.documentButton}
              onPress={() => pickDocument('client_proof_of_address')}
            >
              <Text style={styles.documentButtonText}>
                {formData.client_proof_of_address?.name || 'Upload Proof of Address'}
              </Text>
            </TouchableOpacity>
          </>
        )}

        <TouchableOpacity 
          style={[styles.button, isLoading && styles.buttonDisabled]} 
          onPress={handleSubmit}
          disabled={isLoading}
        >
          <Text style={styles.buttonText}>
            {isLoading ? 'Registering...' : 'Register'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.navigate('Login')}>
          <Text style={styles.link}>Already have an account? Login</Text>
        </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollView: {
    flex: 1,
    backgroundColor: '#fff',
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 30,
  },
  formContainer: {
    backgroundColor: '#fff',
    paddingVertical: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 24,
    color: '#1a1a1a',
  },
  eyebrow: {
    color: '#b8860b',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 20,
    marginBottom: 12,
    color: '#1a1a1a',
  },
  helperText: {
    color: '#6b7280',
    fontSize: 13,
    lineHeight: 19,
    marginTop: -6,
    marginBottom: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 15,
    borderRadius: 8,
    fontSize: 14,
    backgroundColor: '#f9f9f9',
  },
  readOnlyInput: {
    color: '#6b7280',
    backgroundColor: '#f3f4f6',
  },
  passwordWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
    paddingHorizontal: 12,
    paddingVertical: 0,
    marginBottom: 15,
    borderRadius: 8,
    backgroundColor: '#f9f9f9',
    minHeight: 46,
  },
  passwordField: { color: '#111827', fontSize: 14, paddingVertical: 0 },
  toggle: { paddingLeft: 12, paddingVertical: 8 },
  pickerContainer: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    marginBottom: 15,
    backgroundColor: '#f9f9f9',
    overflow: 'hidden',
  },
  label: {
    paddingHorizontal: 12,
    paddingTop: 12,
    fontSize: 14,
    fontWeight: '500',
    color: '#666',
  },
  picker: {
    height: 50,
  },
  documentButton: {
    borderWidth: 1,
    borderColor: '#b8860b',
    borderStyle: 'dashed',
    paddingVertical: 15,
    marginBottom: 12,
    borderRadius: 8,
    backgroundColor: '#fffef5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  documentButtonText: {
    color: '#b8860b',
    fontWeight: '500',
    textAlign: 'center',
  },
  infoPanel: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 15,
  },
  infoTitle: {
    color: '#166534',
    fontWeight: '800',
    marginBottom: 4,
  },
  infoText: {
    color: '#166534',
    fontSize: 13,
    lineHeight: 19,
  },
  infoPanelWarning: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 15,
  },
  infoTitleWarning: {
    color: '#92400e',
    fontWeight: '800',
    marginBottom: 4,
  },
  infoTextWarning: {
    color: '#92400e',
    fontSize: 13,
    lineHeight: 19,
  },
  agreementLink: {
    color: '#047857',
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
    marginTop: 5,
    marginBottom: 10,
  },
  agreementCopy: {
    flex: 1,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 15,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#b8860b',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: '#b8860b',
  },
  checkboxTick: {
    color: '#fff',
    fontWeight: '800',
  },
  checkboxText: {
    flex: 1,
    color: '#374151',
    fontSize: 13,
    lineHeight: 19,
  },
  dropdownButton: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 13,
    marginBottom: 8,
    backgroundColor: '#f9f9f9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownValue: {
    color: '#111827',
    fontWeight: '700',
    flex: 1,
  },
  dropdownPlaceholder: {
    color: '#6b7280',
    flex: 1,
  },
  dropdownActionBox: {
    width: 32,
    height: 32,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  dropdownActionOpen: {
    transform: [{ rotate: '180deg' }],
  },
  dropdownAction: {
    color: '#7c5a02',
    fontWeight: '900',
    fontSize: 24,
    lineHeight: 24,
  },
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 10,
  },
  selectionChip: {
    borderRadius: 6,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  selectionChipText: {
    color: '#78350f',
    fontSize: 12,
  },
  packageSummaryPanel: {
    borderWidth: 1,
    borderColor: '#d1fae5',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
    backgroundColor: '#ecfdf5',
  },
  packageSummaryTitle: {
    color: '#065f46',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  packageSummaryText: {
    color: '#047857',
    fontSize: 13,
    lineHeight: 19,
  },
  packageOption: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 12,
    marginBottom: 9,
    backgroundColor: '#fff',
  },
  packageOptionSelected: {
    borderColor: '#059669',
    backgroundColor: '#ecfdf5',
  },
  packageOptionCopy: {
    flex: 1,
  },
  packageOptionTitle: {
    color: '#1f2937',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  packageOptionText: {
    color: '#6b7280',
    fontSize: 12,
    lineHeight: 18,
  },
  packagePrice: {
    color: '#047857',
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 8,
  },
  selectionPanel: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    padding: 12,
    marginBottom: 15,
    backgroundColor: '#fff',
  },
  selectionGroup: {
    marginBottom: 12,
  },
  groupTitle: {
    color: '#374151',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 8,
  },
  optionRow: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    marginBottom: 7,
    backgroundColor: '#f9fafb',
  },
  optionRowSelected: {
    borderColor: '#b8860b',
    backgroundColor: '#fff7d6',
  },
  optionText: {
    color: '#374151',
    fontSize: 13,
  },
  optionTextSelected: {
    color: '#7c5a02',
    fontWeight: '800',
  },
  button: {
    backgroundColor: '#b8860b',
    paddingVertical: 14,
    borderRadius: 8,
    marginTop: 20,
    marginBottom: 15,
  },
  buttonText: {
    color: '#fff',
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  link: {
    color: '#b8860b',
    textAlign: 'center',
    marginTop: 10,
    fontSize: 14,
  },
});

export default Registration;
