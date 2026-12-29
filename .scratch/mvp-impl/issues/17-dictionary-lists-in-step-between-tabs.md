# 17: Dictionary lists that stay in step between tabs

Found in ticket 14. Each tab reads the list of dictionaries when it
starts and does not see what another tab changes later (STORE-12). When
another tab has removed or replaced a dictionary, its Tab in the
Translation pop-up shows "Dictionary could not be read" with Retry, and
its row in the settings stays as it was (POP-13). Only a reload of the
page brings the new list.

**What to build:** When one tab imports, removes, replaces, reorders,
enables or disables a dictionary, every other open tab shows the same
list in its dictionary settings and the same Tabs in its pop-up, without
a reload.

**To decide first:**

- STORE-12 says that an open session does not pick up another tab's
  changes, and that App settings work the same way. It has to change for
  the dictionary list. The other App settings are not meant here.
- What two tabs that change the list at the same time end up with.
- What a pop-up that is open shows when its dictionary goes away.

**Blocked by:** 14: Several tabs: dictionary pool ownership and version updates

**Status:** ready-for-agent

- [ ] An import, a removal, a replacement, a new order and a change of
      enabled in one tab reach the list and the Tabs of every other tab.
- [ ] A change in one tab does not bring back what another tab has
      removed.
- [ ] STORE-12 and POP-13 say what the app does now.
- [ ] The rules are covered by tests at the levels QA-1 requires, with
      two pages of one context for the end-to-end part (QA-18).

## Comments

### Decisions of the interview

The user decided each of these. "Tab" is a Tab of the pop-up, "tab" a
Browser tab. The rules that say so now are ARCH-25, POP-10, POP-13,
POP-26, POP-27, DICT-20, DICT-25, DICT-31 to DICT-33, STORE-2, STORE-10,
STORE-12, STORE-16, STORE-21 to STORE-24 and QA-18.

1. **Changes at the same time are merged.** Each change is applied to the
   list as it is stored then, not to the copy of the tab. A removal wins
   over any other change of the same dictionary; of two changes of the
   same thing the later one stays.
2. **The Dictionary list is a record of its own** in IndexedDB, apart
   from the App settings, and a change reads and writes it in one
   transaction (ADR 0003). There is no migration and the schema stays at
   version 1: a database of an earlier development build has to be
   deleted by hand.
3. **The other tabs get a signal** over a BroadcastChannel and read the
   list again. They also do so when they become visible.
4. **A waiting or running import** is listed in every tab with its
   progress, and "Cancel" works in each. A failed one stays in the tab
   that started it.
5. **An open pop-up, when another tab changes the list:**
   - A Tab with an article that was found stays until the pop-up closes,
     also when its dictionary is removed or disabled. A Tab without a
     result goes at once.
   - When the dictionary is replaced, the Tab with the old article stays
     and the new import gets no second Tab. Without an article the new
     Tab takes its place at once and looks the Word up.
   - New Tabs and a new order show at once, but the open Tab with an
     article stays the open one.
6. **"Damaged, import again"** (DICT-20), found by a lookup in one tab,
   is shown on the row in every tab, until a replacement has succeeded.
7. **When the list cannot be saved** (STORE-15, STORE-16), the change
   holds in its own tab only, until a reload. A failed change is tried
   again with the next write of the list. The tab still takes over the
   changes of the others, with its own unsaved ones on top.
8. **When the file of a removed dictionary cannot be deleted,** its row
   comes back at once in its place, beside the Notice. This changes the
   decision of ticket 10, by which it stayed away until a reload. The
   other tabs hear of a removal only once it has succeeded.

What follows from them, confirmed by the user as a whole:

- A dictionary without an entry in the list comes last and is enabled.
- When two tabs import the same dictionary, the later import stays, with
  the place and the enablement of the earlier one.
- A tab that is opened during an import lists it too. When the importing
  tab closes, its row goes in every tab.
- Reading the list again writes nothing. What an interrupted operation
  has left is repaired only at the start of a tab, as now.
- No Notice tells of a change made by another tab.
- A click on another Word opens the Tabs of the list as it is then.
- A lookup in a dictionary that has just been removed makes the tab read
  the list again, instead of showing "Dictionary could not be read".
- What a tab itself does to its open pop-up stays as in ticket 10.

Not part of this ticket: the Video state, the other App settings, the
warning "storage not persisted", and a pool that does not open
(STORE-19).

### Modules and tests

The user chose the seams: one new seam, and otherwise the ones there are.

What changes:

- **Seam between tabs (ARCH-25), new:** sends a message to the other
  tabs, gives theirs and tells when one has closed. It carries the signal
  of STORE-23 and the imports of DICT-33.
- **Storage seam:** a third kind of record for the Dictionary list, and
  an operation that reads and writes a record in one transaction. The App
  settings lose their entries of dictionaries.
- **Dictionary store seam:** a way to ask at any time which dictionaries
  are in the pool. Until now only the opening tells it.
- **Dictionary list, imports and replacements in `core`:** they change
  the stored list and take over what other tabs have changed.
- **Tabs of the pop-up in `core`:** they tell a change of this tab from
  one of another (POP-26, POP-27).
- **Composition root:** tells `core` when the page becomes visible.

Where it is tested:

- **Through the whole app in `core`,** with two tabs over shared fakes:
  every rule above, also changes at the same time, a failed write and a
  tab that closes during an import. The tests of an import of the same
  dictionary in two tabs and of the last writer do so already.
- **Contract suites (QA-2),** for the real implementation and its fake:
  the new seam, the new operation of the storage and the new question to
  the dictionary store.
- **End to end,** two pages of one context: what QA-18 names.

A test checks what a user or a caller of a seam can see, never how the
tabs exchange it. Tests that expect the old behaviour change with the
rules: a removed row that stays away after a failed deletion, "Dictionary
could not be read" after a removal in another tab, and entries of
dictionaries in the App settings.
