import { supabase } from '../supabaseClient'

export const saveSummary = async (
  inputText: string,
  summary: string
) => {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) throw new Error('Not authenticated')

  const { error } = await supabase.from('summaries').insert({
    user_id: user.id,
    input_text: inputText,
    summary,
  })

  if (error) throw error
}

export const loadSummaries = async () => {
  const { data, error } = await supabase
    .from('summaries')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data
}
