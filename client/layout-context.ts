import { createContext } from 'react';
import { sidebarLayout } from '../shared/settings';

export const defaults = sidebarLayout.schema.parse({});
export const LayoutContext = createContext(defaults);
