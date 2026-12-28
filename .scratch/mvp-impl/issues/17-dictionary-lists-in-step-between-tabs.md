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

**Status:** needs-triage

- [ ] An import, a removal, a replacement, a new order and a change of
      enabled in one tab reach the list and the Tabs of every other tab.
- [ ] A change in one tab does not bring back what another tab has
      removed.
- [ ] STORE-12 and POP-13 say what the app does now.
- [ ] The rules are covered by tests at the levels QA-1 requires, with
      two pages of one context for the end-to-end part (QA-18).
