import Link from 'next/link';

export default function ReviewPage() {
    return (
        <div style={{ padding: '3rem 1rem', textAlign: 'center' }}>
            <h1>Review</h1>
            <p>The review deck goes here next.</p>
            <Link href="/meets">Back to Meets</Link>
        </div>
    );
}