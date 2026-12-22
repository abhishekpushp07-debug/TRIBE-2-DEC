# P006-A.1F · Choose the phone language again

The quick action previously saved English or Hindi. Returning to the
device language required deleting the preference outside Home. Settings
now has three choices. The marked radio option represents the preference.
Manual Hindi and the phone setting remain distinct on a Hindi phone.

A null editor value removes the override. An explicit reset stores an
empty value in activity state. Only an unread choice remains null so an
earlier preference read cannot undo a reset. The quick action obtains
its target from the same resource set as its label.

P006-A.1F.r3 records the three first failures in the shell test. The
new checks moved to settings.test.mjs to stay within the 250-line
limit. The final scoped run covers that file and the existing shell
checks. The host uses the app's composables with a local choice callback.
It does not verify disk writes, TalkBack speech or real phone behavior.
