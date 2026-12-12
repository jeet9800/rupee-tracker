import { apiRequest } from './client';

export interface GroupItem {
  id: string;
  name: string;
  ownerId: string;
  memberCount: number;
  isOwner: boolean;
  myPersonId: string | null;
}

export interface PersonItem {
  id: string;
  name: string;
  groupId: string;
  isSelf?: boolean;
  userId?: string;
}

export interface OwedByItem {
  personId: string;
  amount: number;
}

export interface GroupEntry {
  id: string;
  type: 'expense' | 'settlement';
  amount: number;
  paidBy: string;
  owedBy: OwedByItem[];
  groupId: string;
  date: string;
  category?: string;
  note?: string;
}

export interface PersonBalance {
  personId: string;
  name: string;
  isSelf: boolean;
  netBalance: number;
}

export interface SimplifiedDebt {
  fromPersonId: string;
  toPersonId: string;
  amount: number;
}

export function fetchGroups(): Promise<{ groups: GroupItem[] }> {
  return apiRequest<{ groups: GroupItem[] }>('/groups');
}

export function createGroup(name: string): Promise<{ group: GroupItem }> {
  return apiRequest<{ group: GroupItem }>('/groups', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function inviteToGroup(
  groupId: string,
  email: string
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(
    `/groups/${encodeURIComponent(groupId)}/invite`,
    {
      method: 'POST',
      body: JSON.stringify({ email }),
    }
  );
}

export function joinGroupByToken(
  token: string
): Promise<{ groupId: string; groupName: string }> {
  return apiRequest<{ groupId: string; groupName: string }>('/groups/join', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export function fetchPeople(groupId?: string): Promise<{ people: PersonItem[] }> {
  const qs = groupId ? `?groupId=${encodeURIComponent(groupId)}` : '';
  return apiRequest<{ people: PersonItem[] }>(`/people${qs}`);
}

export function createPerson(
  name: string,
  groupId?: string
): Promise<{ person: PersonItem }> {
  return apiRequest<{ person: PersonItem }>('/people', {
    method: 'POST',
    body: JSON.stringify({ name, ...(groupId ? { groupId } : {}) }),
  });
}

export function updatePerson(
  id: string,
  name: string
): Promise<{ person: PersonItem }> {
  return apiRequest<{ person: PersonItem }>(`/people/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export function deletePerson(id: string): Promise<{ deletedId: string }> {
  return apiRequest<{ deletedId: string }>(`/people/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchGroupEntries(params: {
  groupId?: string;
  personId?: string;
} = {}): Promise<{ entries: GroupEntry[] }> {
  const query = new URLSearchParams();
  if (params.groupId) query.set('groupId', params.groupId);
  if (params.personId) query.set('personId', params.personId);
  const qs = query.toString();
  return apiRequest<{ entries: GroupEntry[] }>(`/group-expenses${qs ? `?${qs}` : ''}`);
}

export function createGroupExpense(payload: {
  groupId?: string;
  amount: number;
  category: string;
  date: string;
  note?: string;
  paidBy: string;
  splitMode: 'equal' | 'custom';
  participantIds?: string[];
  owedBy?: OwedByItem[];
}): Promise<{ expense: GroupEntry }> {
  return apiRequest<{ expense: GroupEntry }>('/group-expenses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateGroupExpense(
  id: string,
  payload: {
    amount?: number;
    category?: string;
    date?: string;
    note?: string;
    paidBy?: string;
    splitMode?: 'equal' | 'custom';
    participantIds?: string[];
    owedBy?: OwedByItem[];
  }
): Promise<{ expense: GroupEntry }> {
  return apiRequest<{ expense: GroupEntry }>(
    `/group-expenses/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export function deleteGroupExpense(id: string): Promise<{ deletedId: string }> {
  return apiRequest<{ deletedId: string }>(
    `/group-expenses/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    }
  );
}

export function createSettlement(payload: {
  groupId?: string;
  paidBy: string;
  toPersonId: string;
  amount: number;
  date: string;
  note?: string;
}): Promise<{ settlement: GroupEntry }> {
  return apiRequest<{ settlement: GroupEntry }>('/settlements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteSettlement(id: string): Promise<{ deletedId: string }> {
  return apiRequest<{ deletedId: string }>(
    `/settlements/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    }
  );
}

export function fetchGroupBalances(groupId?: string): Promise<{
  balances: PersonBalance[];
  simplifiedDebts: SimplifiedDebt[];
}> {
  const qs = groupId ? `?groupId=${encodeURIComponent(groupId)}` : '';
  return apiRequest<{
    balances: PersonBalance[];
    simplifiedDebts: SimplifiedDebt[];
  }>(`/group/balances${qs}`);
}
