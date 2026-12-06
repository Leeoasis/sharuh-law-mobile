import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

export default function PasswordInput({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  wrapperStyle,
  inputStyle,
  toggleStyle,
  iconColor = '#2563eb',
}) {
  const [visible, setVisible] = useState(false);

  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center' }, wrapperStyle]}>
      <TextInput
        style={[{ flex: 1, minWidth: 0 }, inputStyle]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        accessibilityLabel={accessibilityLabel || placeholder}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? 'Hide password' : 'Show password'}
        accessibilityState={{ selected: visible }}
        onPress={() => setVisible((current) => !current)}
        hitSlop={8}
        style={toggleStyle}
      >
        <MaterialCommunityIcons name={visible ? 'eye-off-outline' : 'eye-outline'} size={21} color={iconColor} />
      </Pressable>
    </View>
  );
}
