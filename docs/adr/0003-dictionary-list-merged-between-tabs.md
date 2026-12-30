# The Dictionary list is a record of its own, and changes to it are merged

Several Browser tabs can be open at once. For the App settings and a Video state the last writer wins with its whole record, but a tab that wrote its old copy of the Dictionary list would undo what another tab has just removed, moved or disabled, even by a change of the volume. So the Dictionary list is a record of its own, apart from the App settings: a change reads and writes it in one IndexedDB transaction and is applied to what is stored then, never to the copy of the tab. The other tabs only get a signal that it has changed and read it again, also when they become visible, so that a lost or late signal leaves no tab with another list. The price is accepted: a change of the list is lost when the page is left in the milliseconds before the read is answered.

## Considered Options

- The list stays in the App settings, and every write of them merges it: then a change of the volume has to read first too, and a write that follows a read is lost when the page is left meanwhile. Not chosen.
- One record per dictionary: simple to merge, but a new order would write several records whose places have to agree. Not chosen.
- The changes themselves are sent to the other tabs: a lost message would leave the lists different until a reload. Not chosen.
