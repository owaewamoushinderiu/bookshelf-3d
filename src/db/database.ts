import Dexie, { type Table } from 'dexie';
import type { Book } from '../types/book';

export class BookShelfDatabase extends Dexie {
  books!: Table<Book, string>;

  constructor() {
    super('BookShelf3D');
    this.version(1).stores({
      // Primary key `id` + indexed fields for sorting and filtering
      books: 'id, order, status, shelfName, isbn, title, author, updatedAt',
    });
  }
}

export const db = new BookShelfDatabase();
