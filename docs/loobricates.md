# Loobricates on the map

A Loobricate is a shelf with an address. It's a community in the Loobrary graph and a row in the app store, and a venue Loobricate is one that people can walk to. This note records how the venue side works and what we decided not to copy from location games like Ingress.

## One place, one Loobricate

A venue gets one Loobricate. If a bar, a workshop or a clubhouse already has one, someone browsing the map joins it instead of creating a duplicate. That's a product rule rather than a database constraint, because two people can legitimately claim the same street corner with slightly different coordinates. A duplicate check within about 60 to 100 metres when creating is the cheap version, and merging two Loobricates is the fix when it still happens.

Location is optional. Some Loobricates are a monastery, a reading group or a club that meets in members' flats, and they have no pin. They work fine through invite links and through the Loobrary, and the map only draws the ones with coordinates.

## What the founder sets

Every Loobricate has a type (`community`, `venue`, `gear`, `talent`) and a join policy.

- `open` (default): anyone with a Loob account can join.
- `invite`: only people an admin adds can join. The join endpoint answers `403 invite_only`, and the Loobrary shows "Invite only" in place of the Join button.

Admins are the owners listed in `admins`, which starts as the creator. When a Loobricate is set to invite, an admin can still join it themselves, and everything else goes through an admin adding the person.

The admin panel has a "Who can join" select for this, the PUT route accepts `joinPolicy`, and the same field is on create so a headless caller can make an invite-only venue in one call.

## House gear

A venue without any gear is just a room. House gear is the PA, the projector, the good chairs, the things that belong to the place and stay there when a member goes home. It's a `houseGear: boolean` flag on a normal resource, so it reuses lending, loans and trust as they are.

- Set by an admin of the Loobricate (the share form shows the checkbox only to them).
- Shown as a "House gear" chip on the resource card in the vault palette.
- Available through REST and MCP (`houseGear` on the resource and add-to-loobricate tools).

House gear sits with the venue at the venue's risk. We don't want to invent insurance, so the social rule is simple: keepers lend their own stuff to people they've met, and trust points are the record of whether that went well.

## Why not Ingress

Ingress and Pokémon Go run on a shared, proprietary portal database, and this doesn't fit here for two reasons. The first one is licensing. Niantic's data and [Wayfarer](https://wayfarer.nianticlabs.com) submissions aren't available under any open licence, there's no public API, and scraping the Intel Map breaks the terms, so a dapp built on top of it couldn't be open source in any meaningful sense. The second one is that a Loobricate doesn't need portal data at all, since it's a row with coordinates that a founder creates. What's worth borrowing from Ingress is the object model rather than the data: a place becomes a visible thing on the map before anything happens there.

If venue autocomplete is wanted later, the usable datasets are permissively licensed ones, starting with [Overture Places](https://overturemaps.org) (CDLA-Permissive-2.0, with Apache-2.0 tooling documented at [docs.overturemaps.org](https://docs.overturemaps.org)) or [Foursquare OS Places](https://opensource.foursquare.com/os-places/) (Apache-2.0, now delivered through Foursquare's portal with an access token). [OpenStreetMap](https://www.openstreetmap.org/copyright) is ODbL, so an app that mixes OSM places into its own dataset owes attribution and share-alike on the derivative database. The map itself is already open: `LoobCompanionMap.tsx` draws [OpenFreeMap](https://openfreemap.org) vector tiles with [MapLibre GL](https://maplibre.org) and geocodes with [Nominatim](https://nominatim.org).

## Not built yet

These are the parts that need scan or visit history the app doesn't record yet:

- A venue-verified badge, earned when the keeper's QR was actually scanned on site.
- Attendance or vouch thresholds as extra join gates (vouch means an existing member puts their name on the joiner).
- A keeper with no agent: for now a venue owner without an account can be set up by someone who has one, and email replies are handled by hand.
- Per-Loobricate map icons.
