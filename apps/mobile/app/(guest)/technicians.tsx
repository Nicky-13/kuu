import { GuestHeaderActions } from '../../src/components/GuestHeaderActions';
import { TechnicianDirectory } from '../../src/components/TechnicianDirectory';

export default function GuestTechnicians() {
  return <TechnicianDirectory headerAction={<GuestHeaderActions />} />;
}
