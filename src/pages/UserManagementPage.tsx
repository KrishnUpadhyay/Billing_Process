import React, { useState } from 'react';
import { Plus, Shield } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { apiRequest } from '@/lib/api';
import { formatDateIST } from '@/lib/format';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import type { UserRole } from '@/types/database';

export function UserManagementPage() {
  const { members, refreshAllData, addToast } = useApp();
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('staff');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({ username, full_name: fullName, password, role })
      });
      setOpen(false);
      setUsername('');
      setFullName('');
      setPassword('');
      await refreshAllData();
      addToast('success', 'User account created');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to create user');
    }
  };

  const updateMember = async (id: string, patch: { role?: UserRole; is_active?: boolean }) => {
    try {
      await apiRequest(`/api/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch)
      });
      await refreshAllData();
      addToast('success', 'User updated');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Update failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Card className="flex-1 border-maroon-200 bg-cream-50 text-xs text-gray-700 dark:bg-gray-900 dark:text-gray-300">
          <div className="flex items-center gap-2 font-semibold text-maroon-900 dark:text-cream-100">
            <Shield className="h-4 w-4" />
            <span>Local Accounts for Laptop &amp; Mobile Wi-Fi</span>
          </div>
          <p className="mt-1">
            Staff and Admin accounts use securely hashed local passwords (`scrypt`). Mobile devices on the same Wi-Fi sign in with these credentials.
          </p>
        </Card>
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Staff / Admin
        </Button>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-cream-50 text-xs uppercase text-gray-600 dark:bg-gray-950">
            <tr>
              <th className="px-4 py-3">Username</th>
              <th className="px-4 py-3">Full Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Added (IST)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {members.map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-3 font-semibold">{m.username}</td>
                <td className="px-4 py-3">{m.full_name}</td>
                <td className="px-4 py-3">
                  <Select value={m.role} onChange={(e) => void updateMember(m.id, { role: e.target.value as UserRole })}>
                    <option value="admin">Admin</option>
                    <option value="staff">Staff</option>
                  </Select>
                </td>
                <td className="px-4 py-3">
                  <button type="button" onClick={() => void updateMember(m.id, { is_active: !m.is_active })}>
                    <Badge tone={m.is_active ? 'success' : 'danger'}>{m.is_active ? 'Active' : 'Disabled'}</Badge>
                  </button>
                </td>
                <td className="px-4 py-3 text-xs text-gray-500">{formatDateIST(m.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Create Local User">
        <form onSubmit={handleCreate} className="space-y-3">
          <Input label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
          <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          <Input label="Password (min 4 chars)" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={4} required />
          <Select label="Role" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            <option value="staff">Staff (Billing, Customers, Stock View)</option>
            <option value="admin">Admin (Full Access)</option>
          </Select>
          <Button type="submit" className="w-full">Create Account</Button>
        </form>
      </Modal>
    </div>
  );
}
