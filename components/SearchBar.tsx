import { TextInput, View } from 'react-native';
import { s } from './ui';

export function SearchBar({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <View>
      <TextInput style={[s.input, { color: '#222' }]} value={value} onChangeText={onChange} placeholder={placeholder}
        placeholderTextColor="#777" autoCorrect={false} autoCapitalize="none" returnKeyType="search"
        clearButtonMode="while-editing" accessibilityLabel={placeholder} />
    </View>
  );
}
