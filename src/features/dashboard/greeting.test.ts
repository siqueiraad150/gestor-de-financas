import { describe, expect, it } from 'vitest'
import { greetingFor } from '@/features/dashboard/greeting'

describe('greetingFor', () => {
  it('usa os limites de 5h, 12h e 18h', () => {
    expect([4, 5, 11, 12, 17, 18, 23, 0].map(greetingFor)).toEqual([
      'Boa noite',
      'Bom dia',
      'Bom dia',
      'Boa tarde',
      'Boa tarde',
      'Boa noite',
      'Boa noite',
      'Boa noite',
    ])
  })
})
