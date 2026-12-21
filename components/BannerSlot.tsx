import type { ReactNode } from 'react';
import { View } from 'react-native';

// Reserved place for a banner ad. Shows nothing until an ad is passed in.
export function BannerSlot({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <View style={{ alignItems: 'center', paddingVertical: 8 }}>{children}</View>;
}
