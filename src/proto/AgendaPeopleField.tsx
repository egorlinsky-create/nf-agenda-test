import React, { useMemo } from 'react';
import { RemoteSearchContext, type IRemoteSearchContextValue } from '@finance/contexts';
import { EditFieldFinalSelectRemote } from '@finance/toolkit/edit-fields';
import type { IFinalSelect } from '@finance/toolkit/final-select';
import { UserLogo } from '@finance/toolkit/lib';
import { createAppStyles } from '@finance/styles';
import type { IAgenda } from '@finance/personal-account/connectors/agenda/types';
import userStyles from 'C:/NF/libs/toolkit/options-format/src/lib/usersToOptions.module.scss';
import './agenda-people.scss';

export type PersonField = 'responsible' | 'participants' | 'taskParticipants';
export type AgendaPerson = { id: string; fullName: string; user?: IAgenda.User };
const cleanName = (value: string) => value.trim().replace(/\s+/g, ' ');
const normalize = (value: string) => cleanName(value).toLocaleLowerCase('ru').replace(/ё/g, 'е');
const nameKey = (value: string) => normalize(value).split(' ').sort().join(' ');
const draftPrefix = 'draft:';
const useStyles = createAppStyles((theme) => ({
  createDraftOption: {
    '& > label': { alignItems: 'center' },
  },
  createDraft: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: theme.numbers.inputSpacingX,
    minHeight: 24,
    color: theme.colors.linkColorTextPrimaryDefault,
  },
}));

export function PersonName({ person }: { person: AgendaPerson }) {
  const names = person.fullName.split(' ');
  return <span className="agenda-person-name">
    <UserLogo user={person.user ?? { surname: names[0], name: names[1] }} size="small" />
    {person.fullName}
    {!person.user && <small>Черновик</small>}
  </span>;
}

const personOption = (person: AgendaPerson): IFinalSelect.Option<string> => ({
  value: person.id,
  label: (query) => {
    const mask = cleanName(query ?? '');
    const start = mask.length > 1 ? normalize(person.fullName).indexOf(normalize(mask)) : -1;
    const names = person.fullName.split(' ');
    return <div className={userStyles.option}>
      <UserLogo user={person.user ?? { surname: names[0], name: names[1] }} size="small" />
      <div className={person.user ? `${userStyles.optionName} ${userStyles.underline}` : userStyles.optionName}>
        {start < 0 ? person.fullName : <>
          {person.fullName.slice(0, start)}
          <b>{person.fullName.slice(start, start + mask.length)}</b>
          {person.fullName.slice(start + mask.length)}
        </>}
      </div>
      {!person.user && <small>Черновик</small>}
    </div>;
  },
  display: <PersonName person={person} />,
  search: (query) => normalize(query).split(' ').every((word) => normalize(person.fullName).includes(word)),
});
export function AgendaPeopleField({ field, activityId, people, value, editable, onSave, startEdit }: {
  startEdit?: boolean;
  field: PersonField;
  activityId: number;
  people: AgendaPerson[];
  value: AgendaPerson[];
  editable: boolean;
  onSave: (people: AgendaPerson[], newDrafts: AgendaPerson[]) => boolean;
}) {
  const styles = useStyles();
  const multi = field !== 'responsible';
  const selectedIds = useMemo(() => value.map((person) => person.id), [value]);
  const remote = useMemo<IRemoteSearchContextValue>(() => ({
    getDefaultValues: ({ value: ids, resolve }) => resolve?.(people.filter((person) => ids.includes(person.id)).map(personOption)),
    onInput: ({ value: query, resolve }) => {
      const name = cleanName(query);
      if (!name) { resolve?.([]); return; }
      const options = people.map(personOption).filter((option) => option.search?.(name, option));
      if (name.split(' ').length >= 2 && !people.some((person) => nameKey(person.fullName) === nameKey(name))) {
        const person = { id: draftPrefix + name, fullName: name };
        options.push({
          ...personOption(person),
          className: styles.createDraftOption,
          label: () => <span className={styles.createDraft}>＋ Создать черновик «{name}»</span>,
        });
      }
      resolve?.(options);
    },
    clear: () => undefined,
  }), [people, styles.createDraft, styles.createDraftOption]);

  return <RemoteSearchContext.Provider value={remote}>
    <EditFieldFinalSelectRemote
      name={field}
      id={activityId}
      remoteName="users"
      value={multi ? selectedIds : selectedIds[0]}
      options={value.map(personOption)}
      isEditable={editable}
      isEdit={startEdit}
      multi={multi}
      noTag={multi}
      isActions
      searchOnlyAfterInput
      clearAfterSelection={multi}
      onChange={(next) => {
        const ids = Array.isArray(next) ? next : next == null ? [] : [next];
        const newDrafts: AgendaPerson[] = [];
        const selected = ids.flatMap((id) => {
          const existing = people.find((person) => person.id === id);
          if (existing) return [existing];
          if (typeof id !== 'string' || !id.startsWith(draftPrefix)) return [];
          const draft = { id, fullName: id.slice(draftPrefix.length) };
          newDrafts.push(draft);
          return [draft];
        });
        onSave(selected, newDrafts);
      }}
    />
  </RemoteSearchContext.Provider>;
}
