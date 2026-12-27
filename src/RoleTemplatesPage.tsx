import { createAccessControlApi, portalsOpenedBy } from '@manacommunityapp/api-sdk';
import { AccessControlView, type AccessControlClient } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

// People are given roles in their own society, so this portal offers only the templates.
const { getCatalogue, getRoles, createRole, saveRole, deleteRole, getHistory } = createAccessControlApi(api);
const client: AccessControlClient = { getCatalogue, getRoles, createRole, saveRole, deleteRole, getHistory };

export default function RoleTemplatesPage() {
  return <AccessControlView client={client} scope="platform" portalsOpenedBy={portalsOpenedBy} />;
}
