# Review checklist for each gate

## Spec gate
- [ ] Summary is 2 sentences
- [ ] Every acceptance criterion is testable (EARS)
- [ ] Failure cases covered (IF … THEN)
- [ ] Out of scope written down
- [ ] No technology in the spec

## Plan gate
- [ ] Follows the constitution (stack, rules)
- [ ] No unneeded dependencies
- [ ] Data model and API contracts match the stories
- [ ] Decisions have a short reason

## Tasks gate
- [ ] Tests come before implementation
- [ ] Every requirement has at least one task (run analyze)
- [ ] Tasks are small enough to review one by one

## Code gate
- [ ] All tests green, including old ones
- [ ] Manual check of each acceptance criterion
- [ ] Spec still describes the system (update or archive)
