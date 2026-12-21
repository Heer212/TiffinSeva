import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { color } from './ui';

export type Tab = { name: string; title: string; icon: ComponentProps<typeof Ionicons>['name'] };

export function RoleTabs({ tabs }: { tabs: Tab[] }) {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: color.brand }}>
      {tabs.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{
          title: t.title,
          tabBarIcon: ({ color, size }) => <Ionicons name={t.icon} color={color as string} size={size} />,
        }} />
      ))}
    </Tabs>
  );
}
