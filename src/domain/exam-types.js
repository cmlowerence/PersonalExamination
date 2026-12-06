export const questionTypes = ['single_select','multi_select','true_false','numeric','integer','assertion_reason'];
export const isNumericQuestion = question => question.type === 'numeric' || question.type === 'integer';

export const examTypes = {
  mock_test: 'Full-length mock',
  sectional_test: 'Sectional test',
  topic_test: 'Topic-wise test',
  previous_paper: 'Previous-year paper',
  quiz: 'Practice quiz'
};
