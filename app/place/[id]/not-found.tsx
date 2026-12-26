import { PlaceNotFound } from '../../../components/PublicPlace';

// Shown for an unknown id and for an invite-only place the visitor may not see:
// one friendly page, the same both times, with a way to the map.
export default function PlaceNotFoundPage() {
  return <PlaceNotFound />;
}
