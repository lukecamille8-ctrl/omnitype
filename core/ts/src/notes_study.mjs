/**
 * Septante v1 — Notes, Checklists & Flashcard Learning (Section 9.1, 12.1, 12.2)
 */

export class NotesAndStudyStore {
  constructor() {
    this.notes = [];
    this.flashcards = [];
  }

  addNote({ title, body, tags = [], isChecklist = false }) {
    const note = {
      note_id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: title || body.split(/\r?\n/)[0].slice(0, 40) || 'Quick Note',
      body,
      tags,
      isChecklist,
      isPinned: false,
      created_at: new Date().toISOString(),
    };
    this.notes.unshift(note);
    return note;
  }

  searchNotes(query = '') {
    const q = query.trim().toLowerCase();
    if (!q) return this.notes;
    return this.notes.filter(
      (n) => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || n.tags.some((t) => t.toLowerCase().includes(q))
    );
  }

  createFlashcard({ front, back, language = 'en' }) {
    const card = {
      card_id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      front,
      back,
      language,
      ease: 2.5,
      intervalDays: 1,
      reviews: 0,
    };
    this.flashcards.push(card);
    return card;
  }

  reviewFlashcard(cardId, quality /* 1..5 */) {
    const card = this.flashcards.find((c) => c.card_id === cardId);
    if (!card) return null;
    card.reviews += 1;
    card.intervalDays = quality >= 3 ? Math.round(card.intervalDays * card.ease) : 1;
    card.ease = Math.max(1.3, card.ease + (0.1 - (5 - quality) * 0.08));
    return card;
  }
}
