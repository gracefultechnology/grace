# Whole-number division for dates and card numbers

[Calendar](./calendarView.md) counts months and weeks from a starting day, in
both directions, and [private-information detection](./conversation.md) counts
the digits of a card number in groups of four and adds up its check digit.
Both work in whole numbers. This library holds the few divisions they share,
one for each fixed size, so the proved code that uses them only adds,
subtracts and multiplies.

## Dividing dates and card digits into whole groups

### Months and weeks before the start count back whole years and weeks

Counting back from January reaches December of the year before, never January
again. Whole years and whole weeks therefore round down, below zero too: one
month before the start is in the year before it, and so are twelve, while
thirteen are in the year before that. Whole years and weeks never pass the
months or days they were counted from, and less than one more would fit.

```quint
pure def wholeYears(months: int): int =
  if (months >= 0) months / 12 else 0 - (11 - months) / 12
pure def wholeWeeks(days: int): int =
  if (days >= 0) days / 7 else 0 - (6 - days) / 7
pure def lawWholeYearsRoundDown(months: int): bool =
  12 * wholeYears(months) <= months and months < 12 * wholeYears(months) + 12
pure def lawWholeWeeksRoundDown(days: int): bool =
  7 * wholeWeeks(days) <= days and days < 7 * wholeWeeks(days) + 7
pure val monthsValues = Set(-25, -24, -13, -12, -11, -1, 0, 1, 11, 12, 13, 24)
pure val daysValues = Set(-15, -14, -8, -7, -6, -1, 0, 1, 6, 7, 8, 14)
```

### The days left after whole weeks name the day of the week

From the first day on, the days left are zero to six. A count below zero keeps
its sign, so what is left of it is never more than zero.

```quint
pure def daysPastWeeks(days: int): int = days % 7
pure def lawDaysPastWeeksAreWithinAWeek(days: int): bool =
  (days >= 0 implies (daysPastWeeks(days) >= 0 and daysPastWeeks(days) < 7 and
    daysPastWeeks(days) == days - 7 * wholeWeeks(days))) and
  (days < 0 implies (daysPastWeeks(days) <= 0 and daysPastWeeks(days) > -7))
```

### Every fourth year is a leap year, except a century that 400 does not divide

2000 was a leap year. 1900 was not and 2100 will not be.

```quint
pure def leapYear(year: int): bool =
  (year % 4 == 0 and year % 100 != 0) or year % 400 == 0
pure def lawCenturiesAreLeapOnlyEveryFourth(century: int): bool =
  century >= 0 implies (leapYear(100 * century) iff century % 4 == 0)
pure val yearValues = Set(1900, 1970, 1972, 2000, 2026, 2028, 2100, 2400)
pure val centuryValues = Set(-1, 0, 16, 19, 20, 21, 24)
```

### Card digits are counted in fours and checked in tens

What is left after whole groups of four digits is zero to three. A card
number's check sum passes only when it is a whole number of tens.

```quint
pure def digitsPastFours(count: int): int = count % 4
pure def checkSumPasses(total: int): bool = total % 10 == 0
pure def lawWholeFoursLeaveTheRest(groups: int, left: int): bool =
  (groups >= 0 and left >= 0 and left < 4) implies digitsPastFours(4 * groups + left) == left
pure def lawOnlyWholeTensPass(tens: int, left: int): bool =
  (tens >= 0 and left >= 0 and left < 10) implies (checkSumPasses(10 * tens + left) iff left == 0)
```
