import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { parseNumber } from '@bill/shared';
import { INPUT_FONT } from '../../fonts';
import { C, shadow } from '../../theme';
import { T } from './Text';

export function Field({ label, error, style, ...rest }: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View style={{ gap: 4 }}>
      <T style={[styles.label, error ? { color: C.danger } : null]}>{label}</T>
      <TextInput
        placeholderTextColor={C.muted}
        accessibilityLabel={label}
        style={[styles.input, error ? styles.inputError : null, style]}
        {...rest}
      />
      {error ? <T style={{ color: C.danger, fontSize: 12 }}>{error}</T> : null}
    </View>
  );
}

/** Number input that keeps empty as null and never turns blank into 0. */
export function MoneyField({ label, value, onChange, error }: { label: string; value: number | null; onChange: (v: number | null) => void; error?: string | null }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  useEffect(() => {
    const n = text.trim() === '' ? null : parseNumber(text);
    if (n !== value) setText(value === null ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Field
      label={label}
      error={error}
      value={text}
      keyboardType="decimal-pad"
      placeholder="0.00"
      style={{ fontSize: 20, textAlign: 'right' }}
      onChangeText={(t) => {
        setText(t);
        onChange(t.trim() === '' ? null : parseNumber(t));
      }}
    />
  );
}

const styles = StyleSheet.create({
  label: { color: C.muted, fontSize: 13 },
  input: { backgroundColor: C.surface, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, minHeight: 48, fontSize: 16, color: C.ink, ...INPUT_FONT, ...shadow },
  inputError: { borderWidth: 2, borderColor: C.danger, backgroundColor: C.dangerSoft },
});
