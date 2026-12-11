import { useId } from 'react';
import styles from './Feed.module.css';

export interface Story {
  _id: string;
  player: string;
  time: string;
  text: string;
}

export interface StoryProps {
  stories: Story[];
}

const TIME_FORMAT = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function StoriesStrip({ stories }: StoryProps) {
  const headingId = useId();
  return (
    <section className={styles.panel} aria-labelledby={headingId}>
      <h2 id={headingId}>Nhật ký sự cố</h2>
      {/* Scrollable region: focusable so keyboard users can scroll it. */}
      <ul
        className={styles.stories}
        tabIndex={0}
        aria-label='Nhật ký sự cố theo thời gian'
      >
        {stories.map((story) => (
          <li key={story._id} className={styles.story}>
            <span className={styles.storyPlayer}>{story.player}</span>
            <time dateTime={story.time}>
              {TIME_FORMAT.format(new Date(story.time))}
            </time>
            <span>{story.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
