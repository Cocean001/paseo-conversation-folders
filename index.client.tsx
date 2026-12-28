import type { PluginClientContext } from '@getpaseo/plugin/client';
import { SidebarWithTabs } from './client/sidebar';
import { messages } from './client/i18n';
export default function contribute(client: PluginClientContext) {
  return client.addSidebarView({ id: 'folders', title: 'FolderKit · Chat Folders', description: messages.message('viewDescription'), Component: SidebarWithTabs });
}
