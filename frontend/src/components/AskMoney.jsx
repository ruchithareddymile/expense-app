import { useEffect, useRef, useState } from 'react'
import { askMoney } from '../api'

const EXAMPLE_QUESTIONS = [
  'How much did I spend on food this month?',
  'What was my biggest expense this year?',
  'What did I spend the most on last month?',
  'How much money do I have left this month?',
]

const moneyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

// The details under an answer: where the money went and the transactions it was added up from.
function AnswerDetails({ result }) {
  if (!result.understood) return null

  return (
    <>
      {result.breakdown.length > 0 ? (
        <ul className="ask-breakdown">
          {result.breakdown.map((row) => (
            <li key={row.category}>
              <span>{row.category}</span>
              <span>{moneyFormatter.format(row.total)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {result.transactions.length > 0 ? (
        <details className="ask-transactions">
          <summary>
            See the transactions
            {result.count > result.transactions.length
              ? ` (latest ${result.transactions.length} of ${result.count})`
              : ` (${result.count})`}
          </summary>
          <ul>
            {result.transactions.map((t) => (
              <li key={t.id}>
                <span className="ask-transaction-text">
                  {t.created_at.split('T')[0]} · {t.category}
                  {t.note ? ` · ${t.note}` : ''}
                </span>
                <span data-type={t.type}>
                  {t.type === 'income' ? '+' : '-'}
                  {moneyFormatter.format(t.amount)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <p className="ask-source">
        {result.source === 'ai' ? 'Question read by AI.' : 'Question read by simple rules.'} The
        numbers are worked out from your transactions.
      </p>
    </>
  )
}

// The chat is read-only: it answers questions and never changes any data.
// The messages live in App.jsx so they are still here after visiting another tab.
function AskMoney({ messages, setMessages }) {
  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const bottomRef = useRef(null)

  useEffect(() => {
    if (messages.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [messages, asking])

  async function ask(text) {
    const trimmed = text.trim()
    if (!trimmed || asking) return

    setMessages((current) => [...current, { role: 'user', text: trimmed }])
    setQuestion('')
    setAsking(true)

    try {
      const result = await askMoney(trimmed)
      setMessages((current) => [...current, { role: 'bot', text: result.answer, result }])
    } catch (e) {
      setMessages((current) => [
        ...current,
        { role: 'bot', text: e instanceof Error ? e.message : 'Something went wrong.', failed: true },
      ])
    } finally {
      setAsking(false)
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    ask(question)
  }

  return (
    <div className="ask-view">
      <p className="ask-intro">
        Ask a question about your own spending in plain English. Answers come only from your
        transactions.
      </p>

      {messages.length === 0 ? (
        <div className="ask-examples">
          {EXAMPLE_QUESTIONS.map((example) => (
            <button
              key={example}
              type="button"
              className="ask-example"
              disabled={asking}
              onClick={() => ask(example)}
            >
              {example}
            </button>
          ))}
        </div>
      ) : (
        <div className="ask-messages" aria-live="polite">
          {messages.map((message, index) => (
            <div
              key={index}
              className={`ask-message ask-message-${message.role}${message.failed ? ' ask-message-failed' : ''}`}
            >
              <p>{message.text}</p>
              {message.result ? <AnswerDetails result={message.result} /> : null}
            </div>
          ))}
          {asking ? <div className="ask-message ask-message-bot ask-thinking">Thinking...</div> : null}
          <div ref={bottomRef} />
        </div>
      )}

      <form className="ask-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={question}
          maxLength={200}
          placeholder="For example: how much did I spend on food last month?"
          aria-label="Your question"
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button type="submit" disabled={asking || !question.trim()}>
          Ask
        </button>
      </form>
    </div>
  )
}

export default AskMoney
