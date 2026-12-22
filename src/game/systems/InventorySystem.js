export class InventorySystem {
  constructor(onChange) {
    this.heldItem = null;
    this.onChange = onChange;
  }

  hasItem() {
    return this.heldItem !== null;
  }

  getHeldItem() {
    return this.heldItem;
  }

  /**
   * Store a collected item only when inventory is empty.
   * Never overwrites an already held item.
   */
  collect(itemSpec) {
    if (!itemSpec || this.heldItem !== null) {
      return false;
    }
    this.heldItem = { ...itemSpec };
    this.onChange?.(this.heldItem);
    return true;
  }

  consume() {
    if (this.heldItem === null) {
      return null;
    }
    const item = this.heldItem;
    this.heldItem = null;
    this.onChange?.(null);
    return item;
  }

  dispose() {
    this.heldItem = null;
    this.onChange = null;
  }
}
