import createIconSetFromIcoMoon from '@expo/vector-icons/createIconSetFromIcoMoon';

const CustomIcon = createIconSetFromIcoMoon(
  require('../assets/icomoon/selection.json'),
  'IcoMoon',
  'icomoon.ttf'
);

export default CustomIcon;