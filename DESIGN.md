# Life on Shuffle Web design

Notion is the master. Apply Scott's shared DESIGN-STANDARD.md in Project Docs under All projects; record product-specific decisions and evidence here.

## Users and purpose
Scott and family, on an iPad propped up as a photo frame or an iPhone in the hand. The goal is to see life's memories every day without choosing them one by one. The primary action is to tick some albums and let them play.

## Personality and delight
Quiet and warm. The photo fills the screen and everything else steps back. The delight is a forgotten photo and the words "9 years ago". The look follows Pale Blue · Web: a serif for dates, dark glass buttons, slow movement.

## Key flows and feedback
- **First use:** one sentence and one button (Sign in with Microsoft), then Settings opens so the first choice is what to show, then Start.
- **Choosing albums:** what's ticked shows at the top as chips with photo counts ("Shuffling 4 albums together"), each removable with a tap, wherever it sits in the lists. Search covers albums and the open folder.
- **Waiting and trouble:** "Finding your photos…" the first time. If OneDrive can't be reached, the photo on screen stays and it tries again. An empty choice says so and opens Settings.
- **Signed out by Microsoft:** it renews quietly if it can, or asks with one button. Choices are kept.

## Devices and adaptation
iPad and iPhone in both orientations, in Safari and from the Home Screen; also computer browsers. The caption sits above the clock on upright screens and beside it on wide ones. On a phone on its side the buttons go in a row and ‹ ❚❚ › move right, clear of the caption. Everything keeps clear of the notch and home bar.

## Accessibility and acceptance
- Every gesture has a button. Buttons are at least 44 px.
- Named controls, native radio buttons, checkboxes and dialog, visible focus, and Esc closes Settings.
- Reduced motion turns off the drift, fades and the popping heart.
- Accept when: several albums play mixed on a real iPad; a day later it's still playing or asks to sign in with one tap; the screen stays on.

## Review evidence and open issues
30 December 2026, before the first release. Checked in Chromium emulating an iPad Pro 11 on its side and an iPhone 13, with a stand-in for Microsoft and drawn photos: signing in, ticking three albums and a nested folder, all four playing with no repeats, back, swipe, double-tap, pause, choices kept after a reload, quiet renewal and its fallback, starting offline and recovering, a mix, and signing out.

Not checked yet: Microsoft's real sign-in and Scott's OneDrive, any real iPad or iPhone, keeping the screen awake in Safari, VoiceOver, larger text, and how big albums perform.
