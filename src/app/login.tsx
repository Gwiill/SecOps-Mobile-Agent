import { router } from 'expo-router';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword
} from 'firebase/auth';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { auth } from '../../firebaseConfig';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleAuth = async () => {
    console.log("-> Botão clicado. Modo de registo:", isRegistering);
    
    if (!email || !password) {
      Alert.alert('Aviso', 'Preencha o e-mail e a palavra-passe.');
      return;
    }

    setLoading(true);
    try {
      if (isRegistering) {
        console.log("-> A tentar criar conta no Firebase com:", email);
        const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        console.log("-> Conta criada com sucesso! UID:", userCredential.user.uid);
        Alert.alert('Sucesso', 'Conta de operador criada!');
      } else {
        console.log("-> A tentar fazer login com:", email);
        const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
        console.log("-> Login efetuado com sucesso! UID:", userCredential.user.uid);
      }

      console.log("-> A redirecionar para o chat principal...");
      router.replace('/'); 
    } catch (error: any) {
      console.error("-> ERRO DETALHADO DO FIREBASE:", error);
      Alert.alert('Erro (' + error.code + ')', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>SECOPS AGENT</Text>
        <Text style={styles.subtitle}>Autenticação de Operador</Text>

        <TextInput
          style={styles.input}
          placeholder="E-mail corporativo / pessoal"
          placeholderTextColor="#8e9baf"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />

        <TextInput
          style={styles.input}
          placeholder="Senha de segurança"
          placeholderTextColor="#8e9baf"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        <TouchableOpacity 
          style={styles.button} 
          onPress={handleAuth} 
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#0d1117" />
          ) : (
            <Text style={styles.buttonText}>
              {isRegistering ? 'REGISTAR OPERADOR' : 'ACESSAR SISTEMA'}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity 
          onPress={() => setIsRegistering(!isRegistering)}
          style={styles.toggleContainer}
        >
          <Text style={styles.toggleText}>
            {isRegistering 
              ? 'Já tem conta? Inicie sessão' 
              : 'Não tem conta? Crie uma agora'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d1117',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#161b22',
    padding: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#30363d',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#00e676',
    letterSpacing: 1,
  },
  subtitle: {
    fontSize: 14,
    color: '#8b949e',
    marginBottom: 24,
  },
  input: {
    width: '100%',
    backgroundColor: '#0d1117',
    color: '#f0f6fc',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#30363d',
    marginBottom: 16,
  },
  button: {
    width: '100%',
    backgroundColor: '#00e676',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonText: {
    color: '#0d1117',
    fontWeight: 'bold',
    fontSize: 15,
  },
  toggleContainer: {
    marginTop: 20,
  },
  toggleText: {
    color: '#58a6ff',
    fontSize: 14,
  },
});