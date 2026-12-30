import '@fontsource-variable/geist';
import '@fontsource/unbounded/700.css';
import '../../theme.css';
import { createRoot } from 'react-dom/client';
import { Playground } from '../../../../../packages/ui/playground/Playground';

createRoot(document.getElementById('root')!).render(<Playground />);
