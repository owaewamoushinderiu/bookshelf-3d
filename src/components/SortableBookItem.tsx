import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Book } from '../types/book';
import { BookItem } from './BookItem';

interface SortableBookItemProps {
  book: Book;
  isEditMode: boolean;
  onSelect: (book: Book) => void;
}

export function SortableBookItem({
  book,
  isEditMode,
  onSelect,
}: SortableBookItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: book.id,
    disabled: !isEditMode,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 30 : 'auto',
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...(isEditMode ? listeners : {})}
      className={[
        'relative flex items-end',
        isEditMode ? 'touch-none' : 'touch-pan-y',
        isEditMode && !isDragging ? 'book-editing-wiggle' : '',
      ].join(' ')}
    >
      <BookItem
        book={book}
        isEditMode={isEditMode}
        isDragging={isDragging}
        onClick={() => {
          if (!isEditMode) {
            onSelect(book);
          }
        }}
      />
    </div>
  );
}
