import { useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { color, s } from './ui';

// Every 30 minutes, stored as 24-hour HH:MM
const slots = Array.from({ length: 48 }, (_, i) =>
  `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

export function formatTime(time: string) {
  const [h, m] = time.split(':');
  return `${Number(h) % 12 || 12}:${m} ${Number(h) < 12 ? 'AM' : 'PM'}`;
}

export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable style={s.input} onPress={() => setOpen(true)} accessibilityRole="button">
        <Text style={{ fontSize: 16, color: value ? color.text : color.muted }}>
          {value ? `${label}: ${formatTime(value)}` : `Select ${label.toLowerCase()}`}
        </Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
          <View style={{ height: '60%', backgroundColor: '#fff', padding: 16, paddingBottom: 32 }}>
            <Text style={s.title}>{label}</Text>
            <FlatList
              data={slots}
              keyExtractor={(t) => t}
              renderItem={({ item }) => (
                <Pressable onPress={() => { onChange(item); setOpen(false); }} style={{ paddingVertical: 14 }}>
                  <Text style={{ fontSize: 18, textAlign: 'center', color: item === value ? color.brand : color.text, fontWeight: item === value ? '700' : '400' }}>
                    {formatTime(item)}
                  </Text>
                </Pressable>
              )}
            />
            <Text style={s.link} onPress={() => setOpen(false)}>Cancel</Text>
          </View>
        </View>
      </Modal>
    </>
  );
}
