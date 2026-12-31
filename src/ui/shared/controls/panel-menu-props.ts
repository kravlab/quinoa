// What a component built around PanelMenu takes and passes on to it.

/** Where the menu of a button of the control panel stands, and whether it is open. */
export interface PanelMenuProps {
  /**
   * Whether the menu stands above the whole panel and not right above its
   * button: for a panel of several rows.
   */
  abovePanel?: boolean;
  /** The height of the stack of Notices, which a menu above the panel leaves free. */
  coveredTop?: number;
  /** Whether the menu is open. An owner that binds it can close the menu. */
  open?: boolean;
}
