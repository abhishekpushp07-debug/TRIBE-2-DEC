# Home and future Android screen text

The local inventory found one production screen, five state labels
in both scripts and no missing translatable Hindi string. Run
`make android-copy` on its own or `make lint` for the standard hook.
It reads main-source XML without installing Android dependencies.
The scope is the base values and values-hi directories. The debug
comparison belongs to its own design review.

Keep one top-level screen per *Screen.kt file, in Kotlin under the
main source set. MyClubScreen.kt uses my_club_loading, my_club_empty,
my_club_ready, my_club_failed and my_club_access_changed. Home keeps
the original unprefixed names. This check finds missing resources.
Rendering and actually using the right text in each state still need
the screen checks. String aliases and placeholders alone are insufficient.

[Three scoped cases](checks.log) · [Eight caught changes](../../P006-A.1E.mut-copy/mutations.json)
