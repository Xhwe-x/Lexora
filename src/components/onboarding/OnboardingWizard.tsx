import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Modal } from '../common/Modal'
import { Button } from '../ui/button'

type Props = { open: boolean; sessionKey: number; onClose: () => void; onAdd: (type: 'word' | 'sentence') => void }
const screens = [
  ['欢迎来到 Lexora', '看中文、敲英文，在打字里记住单词和句子。'],
  ['先从一个单词开始', '每行一个：ability 能力。理解意思后，再用拼写练习巩固它。'],
  ['也可以练习句子', '例如：给我一分钟。 | Give me a minute.'],
  ['可选的本地分析', 'AI 可把句子拆成短语和单词，并补充词性、音标、释义；需要自己接入模型，不接入也能正常练习。']
] as const

export function OnboardingWizard({ open, sessionKey, onClose, onAdd }: Props) {
  const [step, setStep] = useState(0)
  const nextRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { setStep(0) }, [sessionKey])
  if (!open) return null
  const next = () => step === screens.length - 1 ? onClose() : setStep(value => value + 1)
  const add = (type: 'word' | 'sentence') => { onAdd(type); setStep(value => Math.min(screens.length - 1, value + 1)) }
  const [title, detail] = screens[step]
  return createPortal(<Modal open onClose={onClose} initialFocusRef={nextRef} labelledBy="onboarding-title" className="onboardingModal" backdropClassName="modalBackdrop contentFlowBackdrop"><h2 id="onboarding-title">{title}</h2><p>{detail}</p>{step === 1 && <p className="onboardingExample"><b lang="en">ability</b><span>能力</span><Button type="button" variant="secondary" onClick={() => add('word')}>现在添加</Button></p>}{step === 2 && <Button type="button" variant="secondary" onClick={() => add('sentence')}>现在添加</Button>}<div className="onboardingActions"><Button type="button" variant="ghost" onClick={onClose}>跳过</Button><Button ref={nextRef} type="button" onClick={next}>{step === 3 ? '开始练习' : '下一步'}</Button></div><div className="onboardingDots" aria-label={`第 ${step + 1} 步，共 4 步`}>{screens.map((_, index) => <i key={index} className={index === step ? 'active' : ''}/>)}</div></Modal>, document.fullscreenElement ?? document.body)
}
