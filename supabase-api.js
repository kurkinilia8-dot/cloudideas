// Небольшой слой доступа к RPC. Он не раскрывает service/secret key.
window.cloudApi = {
  async createSession(title, questions, adminToken) {
    const { data, error } = await window.supabaseClient.rpc('create_session', {
      p_title: title,
      p_questions: questions.map(text => ({ text })),
      p_admin_token: adminToken
    });
    if (error) throw error;
    return data;
  },

  async getPublicSession(sessionId) {
    const { data, error } = await window.supabaseClient.rpc('get_public_session', {
      p_session_id: sessionId
    });
    if (error) throw error;
    return data;
  },

  async getQuestionCloud(questionId) {
    const { data, error } = await window.supabaseClient.rpc('get_question_cloud', {
      p_question_id: questionId
    });
    if (error) throw error;
    return data || [];
  },

  async getAdminResponses(questionId, adminToken) {
    const { data, error } = await window.supabaseClient.rpc('admin_get_question_responses', {
      p_question_id: questionId,
      p_admin_token: adminToken
    });
    if (error) throw error;
    return data || [];
  },

  async submitResponse(questionId, word, participantId) {
    const { data, error } = await window.supabaseClient.rpc('submit_response', {
      p_question_id: questionId,
      p_word: word,
      p_participant_id: participantId
    });
    if (error) throw error;
    return data;
  },

  async deleteResponse(responseId, adminToken) {
    const { data, error } = await window.supabaseClient.rpc('admin_delete_response', {
      p_response_id: responseId,
      p_admin_token: adminToken
    });
    if (error) throw error;
    return data;
  },

  async setActiveQuestion(sessionId, adminToken, questionId) {
    const { data, error } = await window.supabaseClient.rpc('admin_set_active_question', {
      p_session_id: sessionId,
      p_admin_token: adminToken,
      p_question_id: questionId
    });
    if (error) throw error;
    return data;
  },

  async setStatus(sessionId, adminToken, status) {
    const { data, error } = await window.supabaseClient.rpc('admin_set_status', {
      p_session_id: sessionId,
      p_admin_token: adminToken,
      p_status: status
    });
    if (error) throw error;
    return data;
  },

  async addQuestion(sessionId, adminToken, text) {
    const { data, error } = await window.supabaseClient.rpc('admin_add_question', {
      p_session_id: sessionId, p_admin_token: adminToken, p_text: text
    });
    if (error) throw error;
    return data;
  },

  async editQuestion(questionId, adminToken, text) {
    const { data, error } = await window.supabaseClient.rpc('admin_edit_question', {
      p_question_id: questionId, p_admin_token: adminToken, p_text: text
    });
    if (error) throw error;
    return data;
  },

  async deleteQuestion(questionId, adminToken) {
    const { data, error } = await window.supabaseClient.rpc('admin_delete_question', {
      p_question_id: questionId, p_admin_token: adminToken
    });
    if (error) throw error;
    return data;
  },

  subscribeToSession(sessionId, callback) {
    return window.supabaseClient
      .channel(`session:${sessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` }, callback)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'questions', filter: `session_id=eq.${sessionId}` }, callback)
      .subscribe();
  }
};
