import { RoleTabs } from '../../components/RoleTabs';

export default function ProviderLayout() {
  return <RoleTabs tabs={[
    { name: 'index', title: 'Orders', icon: 'receipt' },
    { name: 'menu', title: 'Menu', icon: 'restaurant' },
    { name: 'profile', title: 'Profile', icon: 'person' },
  ]} />;
}
