# Changelog

## v2.3.0 — Professional expansion
- Added 15 selectable astronaut suit palettes and an in-game wardrobe.
- Added account registration/login without email verification.
- Added scrypt password hashing and signed 30-day session tokens.
- Added Supabase-backed account/profile/cosmetic/stat persistence with local JSON fallback.
- Added server-side friend add/remove/list endpoints.
- Added five new task minigames (memory sequence, pressure fill, sample analysis, frequency tuning, valve balancing).
- Added oxygen emergency and camera-system sabotage with server-side timers and repair validation.
- Expanded station from 11 to 15 named areas and added static environmental props.
- Preserved the Socket.IO room and WebRTC signaling architecture.

## Known limitations
- Friend presence and direct invite notifications are not yet implemented.
- Suit variations are optimized Canvas 2.5D palette variants, not separate 3D meshes.
- Camera sabotage currently has timer/repair gameplay but no interactive CCTV monitor screen.
- Live Render/Supabase and multi-device WebRTC testing requires deployment credentials and real devices.
