import { supabase } from '@/utils/supabase/client';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  FlatList,
  Alert,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  StatusBar,
  Image,
} from 'react-native';
import { User } from '@supabase/supabase-js';

// Type definitions
interface Group {
  id: string;
  name: string;
  description: string;
  invite_code: string;
  created_at: string;
  creator_id: string;
}

interface GroupMember {
  role: string;
  joined_at: string;
  user_id: string;
  firstName?: string;
  lastName?: string;
  profilePhotoUrl?: string;
}

const Groups = () => {
  const [inviteCode, setInviteCode] = useState('');
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  
  // Modal states
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [groupInfoModalVisible, setGroupInfoModalVisible] = useState(false);
  const [renameModalVisible, setRenameModalVisible] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  
  // Create group form
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDescription, setNewGroupDescription] = useState('');
  const [createdInviteCode, setCreatedInviteCode] = useState('');
  
  // Rename group form
  const [renameGroupName, setRenameGroupName] = useState('');

  useEffect(() => {
    getCurrentUser();
    fetchUserGroups();
  }, []);

  const getCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setUser(user);
  };

  const fetchUserGroups = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('group_members')
        .select(`
          groups (
            id,
            name,
            description,
            invite_code,
            created_at,
            creator_id
          )
        `)
        .eq('user_id', user.id);

      if (error) throw error;

      const userGroups = data?.flatMap(item => item.groups).filter(group => group !== null) || [];
      setGroups(userGroups as Group[]);
    } catch (error) {
      Alert.alert('Error', `Unable to fetch groups: ${(error as Error).message}`);
    }
  };

  const joinGroupByInviteCode = async () => {
    if (!inviteCode.trim()) {
      Alert.alert('Error', 'Please enter invite code');
      return;
    }

    if (!user) {
      Alert.alert('Error', 'Please sign in');
      return;
    }

    setLoading(true);
    try {
      const { data: groupData, error: groupError } = await supabase
        .from('groups')
        .select('*')
        .eq('invite_code', inviteCode.toUpperCase())
        .single();

      if (groupError || !groupData) {
        Alert.alert('Error', 'Invalid invite code');
        setLoading(false);
        return;
      }

      const { data: existingMember } = await supabase
        .from('group_members')
        .select('id')
        .eq('group_id', groupData.id)
        .eq('user_id', user.id)
        .single();

      if (existingMember) {
        Alert.alert('Info', 'You are already a member of this group');
        setInviteCode('');
        setLoading(false);
        return;
      }

      const { error: joinError } = await supabase
        .from('group_members')
        .insert([
          {
            group_id: groupData.id,
            user_id: user.id,
            role: 'member'
          }
        ]);

      if (joinError) throw joinError;

      Alert.alert('Success', `Successfully joined group "${groupData.name}"`);
      setInviteCode('');
      fetchUserGroups();
    } catch (error) {
      Alert.alert('Error', `Unable to join group: ${(error as Error).message}`);
    }
    setLoading(false);
  };

  const createGroup = async () => {
    if (!newGroupName.trim()) {
      Alert.alert('Error', 'Please enter group name');
      return;
    }

    if (!user) {
      Alert.alert('Error', 'Please sign in');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('groups')
        .insert([
          {
            name: newGroupName,
            description: newGroupDescription,
            creator_id: user.id
          }
        ])
        .select()
        .single();

      if (error) throw error;

      const { error: memberError } = await supabase
        .from('group_members')
        .insert([
          {
            group_id: data.id,
            user_id: user.id,
            role: 'admin'
          }
        ]);

      if (memberError) throw memberError;

      setCreatedInviteCode(data.invite_code);
      setNewGroupName('');
      setNewGroupDescription('');
      fetchUserGroups();
    } catch (error) {
      Alert.alert('Error', `Unable to create group: ${(error as Error).message}`);
    }
    setLoading(false);
  };

  const renameGroup = async () => {
    if (!renameGroupName.trim()) {
      Alert.alert('Error', 'Please enter a group name');
      return;
    }

    if (!user || !selectedGroup) {
      Alert.alert('Error', 'Please sign in and select a group');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase
        .from('groups')
        .update({ name: renameGroupName })
        .eq('id', selectedGroup.id);

      if (error) throw error;

      Alert.alert('Success', 'Group renamed successfully');
      setRenameGroupName('');
      setRenameModalVisible(false);
      fetchUserGroups();
      // Update selected group
      setSelectedGroup({ ...selectedGroup, name: renameGroupName });
    } catch (error) {
      Alert.alert('Error', `Unable to rename group: ${(error as Error).message}`);
    }
    setLoading(false);
  };

  const fetchGroupMembers = async (groupId: string) => {
    try {
      const { data: membersData, error: membersError } = await supabase
        .from('group_members')
        .select('role, joined_at, user_id')
        .eq('group_id', groupId);

      if (membersError) throw membersError;

      if (!membersData || membersData.length === 0) {
        setGroupMembers([]);
        return;
      }

      const userIds = membersData.map(member => member.user_id);

      const { data: userData, error: userError } = await supabase
        .from('additional_user_data')
        .select('user_id, first_name, last_name, profile_photo_url')
        .in('user_id', userIds);

      if (userError) {
        console.warn('Could not fetch user data:', userError);
        setGroupMembers(membersData);
        return;
      }

      const combinedData = membersData.map(member => {
        const userInfo = userData?.find(user => user.user_id === member.user_id);
        return {
          ...member,
          firstName: userInfo?.first_name,
          lastName: userInfo?.last_name,
          profilePhotoUrl: userInfo?.profile_photo_url,
        };
      });

      setGroupMembers(combinedData);
    } catch (error) {
      Alert.alert('Error', `Unable to fetch group members: ${(error as Error).message}`);
    }
  };

  const deleteGroupMember = async (groupId: string, userId: string) => {
    if (!user) return;

    try {
      const { error } = await supabase
        .from('group_members')
        .delete()
        .eq('group_id', groupId)
        .eq('user_id', userId);

      if (error) throw error;

      Alert.alert('Success', 'Member removed from group');
      fetchGroupMembers(groupId);
    } catch (error) {
      Alert.alert('Error', `Unable to remove member: ${(error as Error).message}`);
    }
  };

  const deleteGroup = async (groupId: string) => {
    if (!user) return;

    try {
      const { error: membersError } = await supabase
        .from('group_members')
        .delete()
        .eq('group_id', groupId);

      if (membersError) throw membersError;

      const { error: groupError } = await supabase
        .from('groups')
        .delete()
        .eq('id', groupId);

      if (groupError) throw groupError;

      Alert.alert('Success', 'Group deleted successfully');
      setGroupInfoModalVisible(false);
      fetchUserGroups();
    } catch (error) {
      Alert.alert('Error', `Unable to delete group: ${(error as Error).message}`);
    }
  };

  const openGroupInfo = (group: Group) => {
    setSelectedGroup(group);
    fetchGroupMembers(group.id);
    setGroupInfoModalVisible(true);
  };

  const closeCreateModal = () => {
    setCreateModalVisible(false);
    setCreatedInviteCode('');
    setNewGroupName('');
    setNewGroupDescription('');
  };

  const closeRenameModal = () => {
    setRenameModalVisible(false);
    setRenameGroupName('');
  };

  const renderGroupItem = ({ item }: { item: Group }) => (
    <TouchableOpacity
      style={styles.groupItem}
      onPress={() => openGroupInfo(item)}
      activeOpacity={0.7}
    >
      <View style={styles.groupHeader}>
        <View style={styles.groupIcon}>
          <Text style={styles.groupIconText}>{item.name.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={styles.groupInfo}>
          <Text style={styles.groupName}>{item.name}</Text>
          {item.description && (
            <Text style={styles.groupDescription} numberOfLines={2}>
              {item.description}
            </Text>
          )}
        </View>
      </View>
      <View style={styles.inviteCodeContainer}>
        <Text style={styles.inviteCodeLabel}>Code:</Text>
        <Text style={styles.inviteCode}>{item.invite_code}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      
      <View style={styles.header}>
        <Text style={styles.title}>Groups</Text>
        <Text style={styles.subtitle}>Organize with friends</Text>
      </View>
      
      <ScrollView 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContainer}
      >
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🎯 Join a group</Text>
          <View style={styles.joinCard}>
            <Text style={styles.joinDescription}>
              Have an invite code? Enter it here to join a group
            </Text>
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.inviteInput}
                placeholder="ABC234"
                value={inviteCode}
                onChangeText={setInviteCode}
                autoCapitalize="characters"
                maxLength={6}
                placeholderTextColor="#999"
              />
              <TouchableOpacity
                style={[styles.joinButton, loading && styles.buttonDisabled]}
                onPress={joinGroupByInviteCode}
                disabled={loading}
                activeOpacity={0.8}
              >
                <Text style={styles.joinButtonText}>
                  {loading ? 'Joining...' : 'Join'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <TouchableOpacity
            style={styles.createButton}
            onPress={() => setCreateModalVisible(true)}
            activeOpacity={0.8}
          >
            <View style={styles.createButtonContent}>
              <Text style={styles.createButtonIcon}>+</Text>
              <View>
                <Text style={styles.createButtonText}>Create new group</Text>
                <Text style={styles.createButtonSubtext}>Invite friends to join</Text>
              </View>
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            👥 Your groups ({groups.length})
          </Text>
          {groups.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>🏔️</Text>
              <Text style={styles.emptyTitle}>No groups</Text>
              <Text style={styles.emptyText}>
                Create a new group or join an existing one using an invite code
              </Text>
            </View>
          ) : (
            <FlatList
              data={groups}
              renderItem={renderGroupItem}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              scrollEnabled={false}
              contentContainerStyle={styles.groupsContainer}
            />
          )}
        </View>
      </ScrollView>

      {/* Create Group Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={createModalVisible}
        onRequestClose={closeCreateModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {createdInviteCode ? (
              <View style={styles.successView}>
                <Text style={styles.successIcon}>🎉</Text>
                <Text style={styles.modalTitle}>Group created!</Text>
                <View style={styles.inviteCodeDisplay}>
                  <Text style={styles.inviteCodeDisplayText}>{createdInviteCode}</Text>
                </View>
                <Text style={styles.inviteCodeInfo}>
                  Share this code with friends so they can join the group
                </Text>
                <TouchableOpacity
                  style={styles.successButton}
                  onPress={closeCreateModal}
                  activeOpacity={0.8}
                >
                  <Text style={styles.successButtonText}>Done</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.modalTitle}>Create new group</Text>
                
                <View style={styles.formGroup}>
                  <Text style={styles.label}>Group name *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Mountain Adventure"
                    value={newGroupName}
                    onChangeText={setNewGroupName}
                    placeholderTextColor="#999"
                  />
                </View>
                
                <View style={styles.formGroup}>
                  <Text style={styles.label}>Group description</Text>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    placeholder="Brief description of the group purpose..."
                    value={newGroupDescription}
                    onChangeText={setNewGroupDescription}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    placeholderTextColor="#999"
                  />
                </View>
                
                <View style={styles.modalButtons}>
                  <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={closeCreateModal}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.cancelButtonText}>Cancel</Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity
                    style={[styles.createModalButton, loading && styles.buttonDisabled]}
                    onPress={createGroup}
                    disabled={loading}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.createModalButtonText}>
                      {loading ? 'Creating...' : 'Create'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Rename Group Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={renameModalVisible}
        onRequestClose={closeRenameModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>Rename group</Text>
              
              <View style={styles.formGroup}>
                <Text style={styles.label}>New group name *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter new group name"
                  value={renameGroupName}
                  onChangeText={setRenameGroupName}
                  placeholderTextColor="#999"
                />
              </View>
              
              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={closeRenameModal}
                  activeOpacity={0.8}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[styles.createModalButton, loading && styles.buttonDisabled]}
                  onPress={renameGroup}
                  disabled={loading}
                  activeOpacity={0.8}
                >
                  <Text style={styles.createModalButtonText}>
                    {loading ? 'Renaming...' : 'Rename'}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Group Info Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={groupInfoModalVisible}
        onRequestClose={() => setGroupInfoModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.groupModalHeader}>
                <View style={styles.groupModalIcon}>
                  <Text style={styles.groupModalIconText}>
                    {selectedGroup?.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.modalTitle}>{selectedGroup?.name}</Text>
              </View>
              
              {selectedGroup?.description && (
                <View style={styles.descriptionContainer}>
                  <Text style={styles.descriptionText}>
                    {selectedGroup.description}
                  </Text>
                </View>
              )}
              
              <View style={styles.inviteSection}>
                <Text style={styles.inviteSectionTitle}>Invite code</Text>
                <View style={styles.inviteCodeDisplay}>
                  <Text style={styles.inviteCodeDisplayText}>
                    {selectedGroup?.invite_code}
                  </Text>
                </View>
              </View>
              
              <View style={styles.membersSection}>
                <Text style={styles.membersSectionTitle}>
                  Group members ({groupMembers.length})
                </Text>
                
                {groupMembers.map((member, index) => {
                  const displayName = member.firstName && member.lastName 
                    ? `${member.firstName} ${member.lastName}`
                    : member.firstName || member.lastName || `User ${member.user_id.substring(0, 8)}...`;
                  
                  const initials = member.firstName && member.lastName
                    ? `${member.firstName.charAt(0)}${member.lastName.charAt(0)}`.toUpperCase()
                    : member.firstName?.charAt(0).toUpperCase() || member.lastName?.charAt(0).toUpperCase() || member.user_id.substring(0, 2).toUpperCase();

                  const isAdmin = groupMembers.find(m => m.user_id === user?.id)?.role === 'admin';
                  const isSelf = member.user_id === user?.id;

                  return (
                    <View key={index} style={styles.memberItem}>
                      <View style={styles.memberAvatar}>
                        {member.profilePhotoUrl ? (
                          <Image 
                            source={{ uri: member.profilePhotoUrl }} 
                            style={styles.memberAvatarImage}
                          />
                        ) : (
                          <Text style={styles.memberAvatarText}>
                            {initials}
                          </Text>
                        )}
                      </View>
                      <View style={styles.memberInfo}>
                        <Text style={styles.memberName}>
                          {displayName}
                        </Text>
                        <Text style={styles.memberRole}>
                          {member.role === 'admin' ? '👑 Admin' : '👤 Member'}
                        </Text>
                      </View>
                      {isAdmin && !isSelf && member.role !== 'admin' && (
                        <TouchableOpacity
                          style={styles.deleteMemberButton}
                          onPress={() => {
                            Alert.alert(
                              'Remove Member',
                              `Are you sure you want to remove ${displayName} from the group?`,
                              [
                                { text: 'Cancel', style: 'cancel' },
                                { 
                                  text: 'Remove', 
                                  style: 'destructive',
                                  onPress: () => deleteGroupMember(selectedGroup!.id, member.user_id)
                                }
                              ]
                            );
                          }}
                        >
                          <Text style={styles.deleteMemberButtonText}>Remove</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </View>

              {selectedGroup && user?.id === selectedGroup.creator_id && (
                <View>
                  <TouchableOpacity
                    style={styles.renameGroupButton}
                    onPress={() => {
                      setRenameGroupName(selectedGroup.name);
                      setRenameModalVisible(true);
                      setGroupInfoModalVisible(false);
                    }}
                  >
                    <Text style={styles.renameGroupButtonText}>Rename Group</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.deleteGroupButton}
                    onPress={() => {
                      Alert.alert(
                        'Delete Group',
                        `Are you sure you want to delete the group "${selectedGroup.name}"? This action cannot be undone.`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          { 
                            text: 'Delete', 
                            style: 'destructive',
                            onPress: () => deleteGroup(selectedGroup.id)
                          }
                        ]
                      );
                    }}
                  >
                    <Text style={styles.deleteGroupButtonText}>Delete Group</Text>
                  </TouchableOpacity>
                </View>
              )}
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setGroupInfoModalVisible(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.closeButtonText}>Close</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    padding: 20,
    paddingBottom: 10,
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#1e293b',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#64748b',
  },
  scrollContainer: {
    paddingBottom: 120, // Extra padding to ensure content is visible above bottom navigation
  },
  section: {
    marginTop: 20,
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 16,
  },
  joinCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  joinDescription: {
    fontSize: 14,
    color: '#64748b',
    marginBottom: 16,
    lineHeight: 20,
  },
  inputContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  inviteInput: {
    flex: 1,
    borderWidth: 2,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    backgroundColor: '#f8fafc',
  },
  joinButton: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 12,
    justifyContent: 'center',
  },
  joinButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  createButton: {
    backgroundColor: '#10b981',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  createButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  createButtonIcon: {
    fontSize: 32,
    color: '#fff',
    fontWeight: 'bold',
  },
  createButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  createButtonSubtext: {
    color: '#d1fae5',
    fontSize: 14,
    marginTop: 2,
  },
  groupsContainer: {
    marginBottom: 10, // Additional margin for the last group
  },
  groupItem: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  groupIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  groupIconText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  groupInfo: {
    flex: 1,
  },
  groupName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 4,
  },
  groupDescription: {
    fontSize: 14,
    color: '#64748b',
    lineHeight: 18,
  },
  inviteCodeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    padding: 8,
  },
  inviteCodeLabel: {
    fontSize: 12,
    color: '#64748b',
    marginRight: 8,
  },
  inviteCode: {
    fontSize: 14,
    fontWeight: '700',
    color: '#3b82f6',
  },
  emptyState: {
    alignItems: 'center',
    padding: 40,
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 20,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 20,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    margin: 20,
    borderRadius: 20,
    padding: 24,
    width: '90%',
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1e293b',
    textAlign: 'center',
    marginBottom: 24,
  },
  formGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  input: {
    borderWidth: 2,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    backgroundColor: '#f9fafb',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: '#f3f4f6',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#374151',
    fontSize: 16,
    fontWeight: '600',
  },
  createModalButton: {
    flex: 1,
    backgroundColor: '#10b981',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  createModalButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  successView: {
    alignItems: 'center',
  },
  successIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  inviteCodeDisplay: {
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    padding: 20,
    marginVertical: 20,
    borderWidth: 2,
    borderColor: '#3b82f6',
  },
  inviteCodeDisplayText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#3b82f6',
    textAlign: 'center',
    letterSpacing: 4,
  },
  inviteCodeInfo: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  successButton: {
    backgroundColor: '#10b981',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
  },
  successButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  groupModalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  groupModalIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  groupModalIconText: {
    color: '#fff',
    fontSize: 36,
    fontWeight: 'bold',
  },
  descriptionContainer: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  descriptionText: {
    fontSize: 14,
    color: '#64748b',
    lineHeight: 20,
  },
  inviteSection: {
    marginBottom: 24,
  },
  inviteSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },
  membersSection: {
    marginBottom: 24,
  },
  membersSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 16,
  },
  memberItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#e5e7eb',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  memberAvatarImage: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  memberAvatarText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#374151',
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1e293b',
  },
  memberRole: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  deleteMemberButton: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  deleteMemberButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  renameGroupButton: {
    backgroundColor: '#f59e0b',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 16,
  },
  renameGroupButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  deleteGroupButton: {
    backgroundColor: '#ef4444',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 16,
  },
  deleteGroupButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  closeButton: {
    backgroundColor: '#3b82f6',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default Groups;