import { MaterialIcons } from '@expo/vector-icons';
import { Image, View } from 'react-native';
import { color } from './ui';

// Dish photo, or a plate icon when there is no photo
export function DishImage({ url, size = 88 }: { url?: string | null; size?: number }) {
  const box = { width: size, height: size, borderRadius: 12, backgroundColor: color.line };
  if (url) return <Image source={{ uri: url }} style={box} resizeMode="cover" />;
  return (
    <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
      <MaterialIcons name="restaurant" size={size * 0.4} color={color.muted} />
    </View>
  );
}