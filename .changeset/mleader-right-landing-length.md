---
'@mlightcad/data-model': patch
---

Stop a MULTILEADER landing at its dogleg length when the leader is attached on the right side of the text without an underline. The content base point is the start of the left-side leader, so extending the landing to it drew a line through the whole label; it is now only used for underlined landings (attachment types 5 / 6 / 8 or `extendLeaderToText`) or when no dogleg length is available
