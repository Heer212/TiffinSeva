import { Pressable, ScrollView, Text } from 'react-native';
import { color } from './ui';

type Props = { options: { label: string; value: string }[]; value: string; onChange: (v: string) => void };

export function FilterChips({ options, value, onChange }: Props) {
  return (
    <ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}
      showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1,
              borderColor: on ? color.brand : color.line, backgroundColor: on ? color.brand : '#fff' }}>
            <Text style={{ color: on ? '#fff' : color.text }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
