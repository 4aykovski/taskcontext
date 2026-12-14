import { describe, expect, it } from 'bun:test'
import { cardNumber, numberDigit } from './card-number'

describe('numberDigit', () => {
  it('цифра хоткея по номеру: у десятой — 0, у остальных — сам номер', () => {
    expect(numberDigit(1)).toBe('1')
    expect(numberDigit(9)).toBe('9')
    expect(numberDigit(10)).toBe('0')
  })
})

describe('cardNumber — номера карточек сводки', () => {
  it('первые девять карточек нумеруются 1…9 по порядку списка', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(index => cardNumber(index))).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9'])
  })

  it('десятая карточка нумеруется 0 — цифрой хоткея Ctrl+0', () => {
    expect(cardNumber(9)).toBe('0')
  })

  it('у одиннадцатой и следующих карточек номера нет', () => {
    expect(cardNumber(10)).toBeNull()
    expect(cardNumber(11)).toBeNull()
    expect(cardNumber(41)).toBeNull()
  })
})
