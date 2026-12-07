/**
 * OmniType 4-Direction Discussion Book & Result Window State Machine (Section 3.3, 3.6, 33.1)
 */

export const WINDOW_STATES = ['closed', 'peek', 'expanded', 'focus', 'minimized'];

function createDiscussion({ title = 'New Discussion', isFreshDraft = true, privacyMode = 'offline_local' } = {}) {
  const now = new Date().toISOString();
  return {
    discussion_id: `disc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title,
    created_at: now,
    updated_at: now,
    last_opened_at: now,
    is_fresh_draft: isFreshDraft,
    is_pinned: false,
    is_archived: false,
    context_policy: 'isolated',
    draft_input: '',
    active_result_id: null,
    scroll_position: 0,
    window_state: 'expanded',
    privacy_mode: privacyMode,
    messages: [],
  };
}

export class DiscussionBook {
  constructor() {
    this.discussions = [createDiscussion({ title: 'Welcome to OmniType', isFreshDraft: true })];
    this.activeIndex = 0;
  }

  getActive() {
    return this.discussions[this.activeIndex];
  }

  setWindowState(nextState) {
    if (!WINDOW_STATES.includes(nextState)) throw new Error(`Invalid window state: ${nextState}`);
    this.getActive().window_state = nextState;
    return nextState;
  }

  expandStep() {
    const order = ['closed', 'minimized', 'peek', 'expanded', 'focus'];
    const cur = this.getActive().window_state;
    const idx = order.indexOf(cur);
    const next = order[Math.min(order.length - 1, idx + 1)];
    return this.setWindowState(next);
  }

  collapseStep() {
    const order = ['closed', 'minimized', 'peek', 'expanded', 'focus'];
    const cur = this.getActive().window_state;
    const idx = order.indexOf(cur);
    const next = order[Math.max(0, idx - 1)];
    return this.setWindowState(next);
  }

  /**
   * Swipe right = previous / older discussion (Section 3.6)
   */
  swipeRight() {
    if (this.activeIndex === 0) {
      return { moved: false, atOldestBoundary: true, active: this.getActive() };
    }
    this.activeIndex -= 1;
    this.getActive().last_opened_at = new Date().toISOString();
    return { moved: true, atOldestBoundary: false, active: this.getActive() };
  }

  /**
   * Swipe left = next / newer discussion; at newest, opens ONE clean fresh discussion.
   * Never generates infinite blank pages.
   */
  swipeLeft() {
    if (this.activeIndex < this.discussions.length - 1) {
      this.activeIndex += 1;
      this.getActive().last_opened_at = new Date().toISOString();
      return { moved: true, createdFresh: false, atFreshBoundary: false, active: this.getActive() };
    }
    const cur = this.getActive();
    if (cur.is_fresh_draft && cur.messages.length === 0 && cur.draft_input.trim() === '') {
      return { moved: false, createdFresh: false, atFreshBoundary: true, active: cur };
    }
    const fresh = createDiscussion({ title: 'Fresh Discussion', isFreshDraft: true });
    this.discussions.push(fresh);
    this.activeIndex = this.discussions.length - 1;
    return { moved: true, createdFresh: true, atFreshBoundary: false, active: fresh };
  }

  saveDraftAndScroll(draftInput, scrollPosition) {
    const cur = this.getActive();
    if (typeof draftInput === 'string') cur.draft_input = draftInput;
    if (typeof scrollPosition === 'number') cur.scroll_position = Math.max(0, scrollPosition);
    cur.updated_at = new Date().toISOString();
  }

  addMessage({ role, content, source = 'local_tool', privacyLabel = 'offline_local' }) {
    const cur = this.getActive();
    const msg = {
      event_id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      discussion_id: cur.discussion_id,
      role,
      content,
      source,
      privacy_label: privacyLabel,
      created_at: new Date().toISOString(),
    };
    cur.messages.push(msg);
    if (cur.is_fresh_draft && role === 'user') {
      cur.is_fresh_draft = false;
      cur.title = content.slice(0, 42) + (content.length > 42 ? '…' : '');
    }
    cur.updated_at = new Date().toISOString();
    return msg;
  }

  togglePin(discussionId) {
    const d = this.discussions.find((x) => x.discussion_id === discussionId);
    if (d) d.is_pinned = !d.is_pinned;
    return d;
  }

  rename(discussionId, title) {
    const d = this.discussions.find((x) => x.discussion_id === discussionId);
    if (d && title.trim()) d.title = title.trim();
    return d;
  }

  search(query) {
    const q = (query ?? '').trim().toLowerCase();
    if (!q) return this.discussions.filter((d) => !d.is_archived);
    return this.discussions.filter((d) => {
      if (d.is_archived) return false;
      if (d.title.toLowerCase().includes(q)) return true;
      return d.messages.some((m) => (m.content || '').toLowerCase().includes(q));
    });
  }
}
