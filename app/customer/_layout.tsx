import { RoleTabs } from '../../components/RoleTabs';

export default function CustomerLayout() {
  return <RoleTabs tabs={[
    { name: 'index', title: 'Tiffins', icon: 'restaurant' },
    { name: 'orders', title: 'My orders', icon: 'receipt' },
    { name: 'profile', title: 'Profile', icon: 'person' },
  ]} />;
}
