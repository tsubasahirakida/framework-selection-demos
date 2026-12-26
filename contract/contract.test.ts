import { change } from './client.ts'
import { baseTests } from './base.ts'
import { loginTests } from './login.ts'
import { mailTests } from './mail.ts'
import { priorityTests } from './priority.ts'

baseTests()
if (change() >= 1) priorityTests()
if (change() >= 2) loginTests()
if (change() >= 3) mailTests()
